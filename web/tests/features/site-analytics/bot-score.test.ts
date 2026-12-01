import { describe, expect, it } from "vitest";
import { ANALYTICS_BOT_SIGNALS } from "@/features/sales-api/contract";
import {
  BOT_SCORE_BOT,
  BOT_SCORE_SUSPECT,
  BOT_SIGNALS,
  BOT_VELOCITY_LIMIT,
  scoreBot,
  type BotSignal,
} from "@/features/site-analytics/bot-score";

const calm = { recentPageViews: 0 };

describe("scoreBot", () => {
  it("işaret yoksa puan 0 ve neden yok", () => {
    expect(scoreBot([], calm)).toEqual({ score: 0, reasons: [] });
  });

  it("kesin işaretler tek başına 100 verir", () => {
    for (const signal of ["ua_bot", "webdriver", "headless"] as const) {
      expect(scoreBot([signal], calm)).toEqual({ score: 100, reasons: [signal] });
    }
  });

  it("zayıf işaretler ağırlığı kadar puan verir ve toplanır", () => {
    expect(scoreBot(["zero_viewport"], calm).score).toBe(30);
    expect(scoreBot(["no_accept_language"], calm).score).toBe(30);
    expect(scoreBot(["no_languages"], calm).score).toBe(20);
    expect(scoreBot(["no_languages", "zero_viewport"], calm)).toEqual({
      score: 50,
      reasons: ["zero_viewport", "no_languages"],
    });
    expect(scoreBot(["zero_viewport", "no_accept_language", "no_languages"], calm).score).toBe(80);
  });

  it("hız yalnızca sınır AŞILINCA 40 puan ve velocity nedeni ekler", () => {
    expect(scoreBot([], { recentPageViews: BOT_VELOCITY_LIMIT })).toEqual({ score: 0, reasons: [] });
    expect(scoreBot([], { recentPageViews: BOT_VELOCITY_LIMIT + 1 })).toEqual({ score: 40, reasons: ["velocity"] });
    expect(scoreBot(["zero_viewport"], { recentPageViews: 99 })).toEqual({
      score: 70,
      reasons: ["zero_viewport", "velocity"],
    });
  });

  it("puan 100'de kesilir; yinelenen işaret bir kez sayılır", () => {
    const all = scoreBot([...BOT_SIGNALS], { recentPageViews: 1000 });
    expect(all.score).toBe(100);
    expect(all.reasons).toEqual([...BOT_SIGNALS, "velocity"]);
    expect(scoreBot(["no_languages", "no_languages"], calm)).toEqual({ score: 20, reasons: ["no_languages"] });
  });

  it("eşikler ve işaret kümesi sözleşmeyle uyumludur", () => {
    expect([BOT_SCORE_SUSPECT, BOT_SCORE_BOT]).toEqual([40, 70]);
    const contract: readonly BotSignal[] = ANALYTICS_BOT_SIGNALS;
    expect([...contract].sort()).toEqual([...BOT_SIGNALS].sort());
  });
});
