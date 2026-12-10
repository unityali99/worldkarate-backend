import { describe, it, expect, vi, afterEach } from "vitest";
import path from "path";
import {
  buildAssetPrefix,
  buildFfmpegHlsArgs,
  buildKeyInfoContent,
  buildPendingEndpoint,
  parseCliArgs,
  parseFfprobeDuration,
} from "../scripts/wk-publish";
import {
  getPrivateObjectBuffer,
  putPrivateObject,
} from "../utils/arvanStorage";

const ORIGINAL_FETCH = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  vi.restoreAllMocks();
});

describe("wk-publish helpers", () => {
  it("builds hls/{courseId}/{lessonId}/{rand8} asset prefixes", () => {
    expect(buildAssetPrefix(12, 7, "a8f3c1d2")).toBe("hls/12/7/a8f3c1d2");
    expect(buildAssetPrefix(12, 7)).toMatch(/^hls\/12\/7\/[0-9a-f]{8}$/);
  });

  it("builds HLS key info file using __KEY_URI__ placeholder", () => {
    const content = buildKeyInfoContent("/tmp/enc.key");
    expect(content).toBe("__KEY_URI__\n/tmp/enc.key\n");
  });

  it("builds 4-second independent-segment AES-128 HLS ffmpeg arguments", () => {
    const args = buildFfmpegHlsArgs("/tmp/in.mp4", "/tmp/keyinfo.txt", "/tmp/out");
    expect(args).toContain("-hls_time");
    expect(args[args.indexOf("-hls_time") + 1]).toBe("4");
    expect(args).toContain("-hls_key_info_file");
    expect(args[args.indexOf("-hls_key_info_file") + 1]).toBe("/tmp/keyinfo.txt");
    expect(args).toContain(path.join("/tmp/out", "seg_%03d.ts"));
    expect(args[args.length - 1]).toBe(path.join("/tmp/out", "master.m3u8"));
  });

  it("parses ffprobe duration output and rejects invalid numbers", () => {
    expect(parseFfprobeDuration("123.6\n")).toBe(124);
    expect(parseFfprobeDuration("0")).toBe(0);
    expect(() => parseFfprobeDuration("N/A")).toThrow("Invalid ffprobe duration");
    expect(() => parseFfprobeDuration("-5")).toThrow("Invalid ffprobe duration");
  });

  it("parses CLI flags cleanly", () => {
    const parsed = parseCliArgs([
      "--file",
      "./video.mp4",
      "--course",
      "5",
      "--lesson",
      "19",
      "--api",
      "https://api.worldkarate.ir/",
      "--limit",
      "2",
    ]);

    expect(parsed).toEqual({
      file: "./video.mp4",
      courseId: 5,
      lessonId: 19,
      apiBaseUrl: "https://api.worldkarate.ir",
      limit: 2,
    });

    expect(parseCliArgs(["--courseId", "12"]).courseId).toBe(12);
    expect(buildPendingEndpoint()).toBe("/pipeline/pending");
    expect(buildPendingEndpoint(12)).toBe("/pipeline/pending?courseId=12");
    expect(() => buildPendingEndpoint(-1)).toThrow("Invalid courseId");
  });
});

describe("arvanStorage binary GET & PUT", () => {
  it("getPrivateObjectBuffer downloads binary bytes on 200 and returns null on 404", async () => {
    const payload = Buffer.from([1, 2, 3, 4]);
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(payload, { status: 200 }))
      .mockResolvedValueOnce(new Response("Not Found", { status: 404 }));
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const buf = await getPrivateObjectBuffer("masters/1/102.mp4");
    expect(buf?.equals(payload)).toBe(true);
    expect(await getPrivateObjectBuffer("masters/1/999.mp4")).toBeNull();
  });

  it("putPrivateObject signs a PUT request with Content-Type and payload SHA256", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 200 }));
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const body = Buffer.from("encrypted-ts-segment");
    await putPrivateObject("hls/1/102/abcd1234/seg_000.ts", body, "video/mp2t");

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(
      "https://s3.ir-central1.arvanstorage.ir/worldkarate/hls/1/102/abcd1234/seg_000.ts",
    );
    expect(init?.method).toBe("PUT");
    const headers = init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("video/mp2t");
    expect(headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=test-access-key\//);
  });
});
