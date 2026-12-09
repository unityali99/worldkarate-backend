import { describe, it, expect, vi, afterEach } from "vitest";
import {
  createPresignedGetUrl,
  getPrivateObjectText,
  rewriteHlsManifest,
} from "../utils/arvanStorage";

const ORIGINAL_FETCH = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  vi.restoreAllMocks();
});

describe("arvanStorage", () => {
  it("generates a deterministic path-style SigV4 pre-signed GET URL", () => {
    const fixedDate = new Date("2026-12-09T12:00:00.000Z");
    const url = createPresignedGetUrl("hls/1/101/abc12345/seg_000.ts", 600, fixedDate);
    const parsed = new URL(url);

    expect(parsed.origin).toBe("https://s3.ir-central1.arvanstorage.ir");
    expect(parsed.pathname).toBe("/worldkarate/hls/1/101/abc12345/seg_000.ts");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe(
      "AWS4-HMAC-SHA256",
    );
    expect(parsed.searchParams.get("X-Amz-Credential")).toBe(
      "test-access-key/20261209/ir-central1/s3/aws4_request",
    );
    expect(parsed.searchParams.get("X-Amz-Date")).toBe("20261209T120000Z");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(parsed.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(
      /^[0-9a-f]{64}$/,
    );

    const same = createPresignedGetUrl("hls/1/101/abc12345/seg_000.ts", 600, fixedDate);
    expect(url).toBe(same);
  });

  it("rewrites __KEY_URI__ and relative segment lines while preserving HLS tags", () => {
    const raw = [
      "#EXTM3U",
      "#EXT-X-VERSION:3",
      "#EXT-X-TARGETDURATION:4",
      '#EXT-X-KEY:METHOD=AES-128,URI="__KEY_URI__"',
      "#EXTINF:4.000,",
      "seg_000.ts",
      "#EXTINF:3.500,",
      "seg_001.ts",
      "#EXT-X-ENDLIST",
    ].join("\r\n");

    const rewritten = rewriteHlsManifest(raw, {
      assetPrefix: "/hls/1/101/abc12345/",
      keyUri: "/course/1/lesson/101/key?t=ticket123",
      signSegmentUrl: (key) => `https://signed.example/${key}`,
    });

    expect(rewritten.split("\n")).toEqual([
      "#EXTM3U",
      "#EXT-X-VERSION:3",
      "#EXT-X-TARGETDURATION:4",
      '#EXT-X-KEY:METHOD=AES-128,URI="/course/1/lesson/101/key?t=ticket123"',
      "#EXTINF:4.000,",
      "https://signed.example/hls/1/101/abc12345/seg_000.ts",
      "#EXTINF:3.500,",
      "https://signed.example/hls/1/101/abc12345/seg_001.ts",
      "#EXT-X-ENDLIST",
    ]);
  });

  it("rejects path traversal and absolute URLs in manifest segments", () => {
    expect(() =>
      rewriteHlsManifest("../secret.ts", {
        assetPrefix: "hls/1/101/abc",
        keyUri: "/k",
      }),
    ).toThrow("Unsafe HLS segment reference");

    expect(() =>
      rewriteHlsManifest("https://evil.example/a.ts", {
        assetPrefix: "hls/1/101/abc",
        keyUri: "/k",
      }),
    ).toThrow("Unsafe HLS segment reference");
  });

  it("getPrivateObjectText signs S3 GET, returns text on 200, and null on 404", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("#EXTM3U\nseg_000.ts", { status: 200 }),
      )
      .mockResolvedValueOnce(new Response("Not Found", { status: 404 }));
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const okText = await getPrivateObjectText("hls/1/101/abc/master.m3u8");
    expect(okText).toBe("#EXTM3U\nseg_000.ts");

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(
      "https://s3.ir-central1.arvanstorage.ir/worldkarate/hls/1/101/abc/master.m3u8",
    );
    expect((init?.headers as Record<string, string>).Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=test-access-key\//,
    );

    const missing = await getPrivateObjectText("hls/1/101/abc/missing.m3u8");
    expect(missing).toBeNull();
  });
});
