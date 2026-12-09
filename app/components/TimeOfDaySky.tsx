"use client";

import { useEffect } from "react";
import { TIME_OF_DAY_ATTR, timeOfDayAt } from "@/lib/timeOfDay";

/**
 * 開いているあいだに時間帯の境目（例：16時）をまたいだら、html の時間帯を差し替える。
 * 空の色は CSS の transition でゆっくり移るので、出題中に切り替わっても目を引かない。
 * 最初の時間帯は layout の インライン script が描画前に載せている。
 */
export default function TimeOfDaySky() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      const next = timeOfDayAt(new Date());
      if (root.getAttribute(TIME_OF_DAY_ATTR) !== next) root.setAttribute(TIME_OF_DAY_ATTR, next);
    };
    update();
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return null;
}
