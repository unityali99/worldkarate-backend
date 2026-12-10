import crypto from "crypto";
import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import {
  getPrivateObjectBuffer,
  putPrivateObject,
} from "../utils/arvanStorage";

const execFileAsync = promisify(execFile);

export function buildAssetPrefix(
  courseId: number,
  lessonId: number,
  randomHex = crypto.randomBytes(4).toString("hex"),
): string {
  return `hls/${courseId}/${lessonId}/${randomHex}`;
}

export function buildKeyInfoContent(keyFilePath: string): string {
  return `__KEY_URI__\n${keyFilePath}\n`;
}

export function buildFfmpegHlsArgs(
  inputPath: string,
  keyInfoPath: string,
  outputDir: string,
): string[] {
  return [
    "-y",
    "-i",
    inputPath,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "22",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-force_key_frames",
    "expr:gte(t,n_forced*4)",
    "-hls_time",
    "4",
    "-hls_playlist_type",
    "vod",
    "-hls_flags",
    "independent_segments",
    "-hls_key_info_file",
    keyInfoPath,
    "-hls_segment_filename",
    path.join(outputDir, "seg_%03d.ts"),
    path.join(outputDir, "master.m3u8"),
  ];
}

export function parseFfprobeDuration(stdout: string): number {
  const value = Number(stdout.trim());
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid ffprobe duration output: "${stdout.trim()}"`);
  }
  return Math.round(value);
}

export interface CliOptions {
  file?: string;
  courseId?: number;
  lessonId?: number;
  apiBaseUrl: string;
  limit?: number;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const defaultApi = (
    process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 3000}`
  ).replace(/\/+$/, "");

  const opts: CliOptions = { apiBaseUrl: defaultApi };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--file" && next) {
      opts.file = next;
      i++;
    } else if ((arg === "--course" || arg === "--courseId") && next) {
      opts.courseId = Number(next);
      i++;
    } else if (arg === "--lesson" && next) {
      opts.lessonId = Number(next);
      i++;
    } else if (arg === "--api" && next) {
      opts.apiBaseUrl = next.replace(/\/+$/, "");
      i++;
    } else if (arg === "--limit" && next) {
      opts.limit = Number(next);
      i++;
    }
  }

  return opts;
}

export function buildPendingEndpoint(courseId?: number): string {
  if (courseId === undefined) {
    return "/pipeline/pending";
  }
  if (!Number.isInteger(courseId) || courseId <= 0) {
    throw new Error(`Invalid courseId: ${courseId}`);
  }
  return `/pipeline/pending?courseId=${courseId}`;
}

async function pipelineFetch<T>(
  apiBaseUrl: string,
  workerToken: string,
  endpoint: string,
  init?: { method?: "GET" | "POST"; body?: unknown },
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${apiBaseUrl}${endpoint}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${workerToken}`,
      ...(init?.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    signal: AbortSignal.timeout(30_000),
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

async function packageAndUpload(
  inputPath: string,
  courseId: number,
  lessonId: number,
  workDir: string,
): Promise<{ durationSec: number; assetPrefix: string; rawKeyBase64: string }> {
  const { stdout: probeOut } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    inputPath,
  ]);
  const durationSec = parseFfprobeDuration(probeOut);

  const rawKey = crypto.randomBytes(16);
  const keyFilePath = path.join(workDir, "enc.key");
  const keyInfoPath = path.join(workDir, "keyinfo.txt");
  const outDir = path.join(workDir, "hls");

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(keyFilePath, rawKey);
  await fs.writeFile(keyInfoPath, buildKeyInfoContent(keyFilePath), "utf8");

  await execFileAsync("ffmpeg", buildFfmpegHlsArgs(inputPath, keyInfoPath, outDir));

  const assetPrefix = buildAssetPrefix(courseId, lessonId);
  const entries = await fs.readdir(outDir);

  for (const name of entries) {
    const body = await fs.readFile(path.join(outDir, name));
    const contentType = name.endsWith(".m3u8")
      ? "application/vnd.apple.mpegurl"
      : "video/mp2t";
    await putPrivateObject(`${assetPrefix}/${name}`, body, contentType);
  }

  return {
    durationSec,
    assetPrefix,
    rawKeyBase64: rawKey.toString("base64"),
  };
}

async function processLessonJob(
  opts: CliOptions,
  workerToken: string,
  job: { courseId: number; lessonId: number; masterKey?: string; localFile?: string },
) {
  const workDir = await fs.mkdtemp(
    path.join(os.tmpdir(), `wk-publish-${job.lessonId}-`),
  );

  try {
    let inputPath = job.localFile;
    if (!inputPath) {
      if (!job.masterKey) {
        throw new Error(`Lesson ${job.lessonId} has no masterKey`);
      }
      const rawBuffer = await getPrivateObjectBuffer(job.masterKey);
      if (!rawBuffer) {
        throw new Error(`Master object not found: ${job.masterKey}`);
      }
      inputPath = path.join(workDir, "master.mp4");
      await fs.writeFile(inputPath, rawBuffer);
    }

    const artifact = await packageAndUpload(
      inputPath,
      job.courseId,
      job.lessonId,
      workDir,
    );

    const complete = await pipelineFetch<{ success?: boolean; message?: string }>(
      opts.apiBaseUrl,
      workerToken,
      `/pipeline/complete/${job.lessonId}`,
      { method: "POST", body: artifact },
    );

    if (complete.status !== 200) {
      throw new Error(
        `Complete failed (${complete.status}): ${complete.data.message || "unknown error"}`,
      );
    }

    console.log(
      `Published lesson ${job.lessonId} (course ${job.courseId}) -> ${artifact.assetPrefix} (${artifact.durationSec}s)`,
    );
  } catch (err: any) {
    const failureInfo = String(err?.message || err).slice(0, 1900);
    console.error(`Lesson ${job.lessonId} failed: ${failureInfo}`);
    await pipelineFetch(
      opts.apiBaseUrl,
      workerToken,
      `/pipeline/fail/${job.lessonId}`,
      { method: "POST", body: { failureInfo } },
    ).catch(() => undefined);
    throw err;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

async function runCli() {
  const workerToken = process.env.PIPELINE_WORKER_TOKEN?.trim();
  if (!workerToken) {
    throw new Error("PIPELINE_WORKER_TOKEN is not configured");
  }

  const opts = parseCliArgs(process.argv.slice(2));

  if (opts.file) {
    if (!opts.courseId || !opts.lessonId) {
      throw new Error("--file mode requires --course <id> and --lesson <id>");
    }
    const claim = await pipelineFetch<{ lesson?: { id: number }; message?: string }>(
      opts.apiBaseUrl,
      workerToken,
      `/pipeline/claim/${opts.lessonId}`,
      { method: "POST" },
    );
    if (claim.status !== 200) {
      throw new Error(
        `Claim failed (${claim.status}): ${claim.data.message || "conflict"}`,
      );
    }
    await processLessonJob(opts, workerToken, {
      courseId: opts.courseId,
      lessonId: opts.lessonId,
      localFile: opts.file,
    });
    return;
  }

  const pendingEndpoint = buildPendingEndpoint(opts.courseId);
  const pendingRes = await pipelineFetch<{
    pending: Array<{ lessonId: number; courseId: number; masterKey: string }>;
  }>(opts.apiBaseUrl, workerToken, pendingEndpoint);

  if (pendingRes.status !== 200) {
    throw new Error(`Failed to fetch ${pendingEndpoint} (${pendingRes.status})`);
  }

  const jobs =
    opts.limit && opts.limit > 0
      ? pendingRes.data.pending.slice(0, opts.limit)
      : pendingRes.data.pending;

  if (jobs.length === 0) {
    console.log("No pending lessons to publish.");
    return;
  }

  for (const job of jobs) {
    const claim = await pipelineFetch<{
      lesson?: { id: number; courseId: number; masterKey: string };
    }>(opts.apiBaseUrl, workerToken, `/pipeline/claim/${job.lessonId}`, {
      method: "POST",
    });

    if (claim.status === 409) {
      console.log(`Skipping lesson ${job.lessonId}: already claimed.`);
      continue;
    }
    if (claim.status !== 200 || !claim.data.lesson) {
      console.error(`Failed to claim lesson ${job.lessonId} (${claim.status})`);
      continue;
    }

    await processLessonJob(opts, workerToken, {
      courseId: claim.data.lesson.courseId,
      lessonId: claim.data.lesson.id,
      masterKey: claim.data.lesson.masterKey,
    });
  }
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
