import { describe, it, expect, afterEach } from "vitest";
import jwt from "jsonwebtoken";
import {
  PLAYBACK_TICKET_TTL_SEC,
  signPlaybackTicket,
  verifyPlaybackTicket,
} from "../utils/playbackTicket";

const ORIGINAL_PLAYBACK_SECRET = process.env.PLAYBACK_TOKEN_SECRET;

afterEach(() => {
  if (ORIGINAL_PLAYBACK_SECRET === undefined) {
    delete process.env.PLAYBACK_TOKEN_SECRET;
  } else {
    process.env.PLAYBACK_TOKEN_SECRET = ORIGINAL_PLAYBACK_SECRET;
  }
});

describe("playbackTicket", () => {
  it("signs and verifies a ticket with uid", () => {
    const { token, expiresAt } = signPlaybackTicket({
      cid: 12,
      lid: 101,
      uid: 7,
      prv: false,
    });

    const verified = verifyPlaybackTicket(token);
    expect(verified).not.toBeNull();
    expect(verified).toMatchObject({
      cid: 12,
      lid: 101,
      uid: 7,
      prv: false,
    });
    expect(verified!.exp - verified!.iat).toBe(PLAYBACK_TICKET_TTL_SEC);
    expect(new Date(expiresAt).getTime()).toBe(verified!.exp * 1000);
  });

  it("signs and verifies an anonymous preview ticket without uid", () => {
    const { token } = signPlaybackTicket({
      cid: 3,
      lid: 55,
      prv: true,
    });

    const verified = verifyPlaybackTicket(token);
    expect(verified).not.toBeNull();
    expect(verified!.uid).toBeUndefined();
    expect("uid" in verified!).toBe(false);
    expect(verified!.prv).toBe(true);
  });

  it("rejects an expired ticket", () => {
    const { token } = signPlaybackTicket(
      { cid: 1, lid: 2, uid: 3, prv: false },
      -10,
    );

    expect(verifyPlaybackTicket(token)).toBeNull();
  });

  it("rejects a ticket signed with JWT_SECRET instead of PLAYBACK_TOKEN_SECRET", () => {
    const forged = jwt.sign(
      { cid: 1, lid: 2, uid: 3, prv: false },
      process.env.JWT_SECRET!,
      { algorithm: "HS256", expiresIn: 600 },
    );

    expect(verifyPlaybackTicket(forged)).toBeNull();
  });

  it("throws when signing without PLAYBACK_TOKEN_SECRET and returns null on verify", () => {
    const { token } = signPlaybackTicket({ cid: 1, lid: 2, prv: true });
    delete process.env.PLAYBACK_TOKEN_SECRET;

    expect(() =>
      signPlaybackTicket({ cid: 1, lid: 2, prv: true }),
    ).toThrow("PLAYBACK_TOKEN_SECRET is not configured");
    expect(verifyPlaybackTicket(token)).toBeNull();
  });

  it("returns null for malformed payloads", () => {
    const badClaims = jwt.sign(
      { cid: "not-a-number", lid: 2, prv: true },
      process.env.PLAYBACK_TOKEN_SECRET!,
      { algorithm: "HS256", expiresIn: 600 },
    );

    expect(verifyPlaybackTicket(badClaims)).toBeNull();
    expect(verifyPlaybackTicket("garbage.token.value")).toBeNull();
    expect(verifyPlaybackTicket("")).toBeNull();
  });
});
