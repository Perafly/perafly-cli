/*
 * Ölçüm ekranının saf hesaplarının testleri: aralık, değişim, eksen ve grafiğin noktaları.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaPath, axisOf, changeOf, hasTraffic, labelIndexes, linePoints, rangeDays, rangeOf, xOf, yOf } from "./analytics";

test("aralık: adresteki değer, tanınmayan ya da eksikse 30 gün", () => {
  assert.equal(rangeOf("7d"), "7d");
  assert.equal(rangeOf("90d"), "90d");
  assert.equal(rangeOf("1y"), "30d");
  assert.equal(rangeOf(undefined), "30d");
  assert.equal(rangeOf(["7d"]), "30d");
  assert.equal(rangeDays("7d"), 7);
  assert.equal(rangeDays("90d"), 90);
});

test("değişim: yön ve tam yüzde; önceki dönem yoksa ya da sıfırsa tanımsız", () => {
  assert.deepEqual(changeOf(800, 700), { direction: "up", percent: 14 });
  assert.deepEqual(changeOf(210, 230), { direction: "down", percent: 9 });
  assert.deepEqual(changeOf(100, 100), { direction: "flat", percent: 0 });
  // Yuvarlanınca sıfır kalan değişim düz sayılır
  assert.deepEqual(changeOf(1001, 1000), { direction: "flat", percent: 0 });
  assert.deepEqual(changeOf(0, 50), { direction: "down", percent: 100 });
  assert.deepEqual(changeOf(30, 1), { direction: "up", percent: 2900 });
  assert.equal(changeOf(10, 0), null);
  assert.equal(changeOf(10, null), null);
  assert.equal(changeOf(null, 10), null);
  assert.equal(changeOf(Number.NaN, 10), null);
});

test("eksen: en büyük değeri kapsayan yuvarlak sınır, eşit aralıklı çizgiler", () => {
  assert.deepEqual(axisOf([0, 800, 120]), { top: 800, ticks: [0, 200, 400, 600, 800] });
  assert.deepEqual(axisOf([27, 8]), { top: 40, ticks: [0, 10, 20, 30, 40] });
  assert.deepEqual(axisOf([3]), { top: 4, ticks: [0, 1, 2, 3, 4] });
  assert.deepEqual(axisOf([901]), { top: 2000, ticks: [0, 500, 1000, 1500, 2000] });
  // Boş dönem: düz çizgi, yine bir eksen
  assert.deepEqual(axisOf([0, 0]), { top: 4, ticks: [0, 1, 2, 3, 4] });
  assert.deepEqual(axisOf([]), { top: 4, ticks: [0, 1, 2, 3, 4] });
});

test("noktalar: ilk değer solda, son değer sağda; sıfır altta, sınır üstte", () => {
  assert.equal(xOf(0, 3, 300), 0);
  assert.equal(xOf(2, 3, 300), 300);
  assert.equal(xOf(0, 1, 300), 150);
  assert.equal(yOf(0, 40, 200), 200);
  assert.equal(yOf(40, 40, 200), 0);
  assert.equal(yOf(10, 40, 200), 150);
  // Eksi değer ve sınırı aşan değer çizimin içinde kalır
  assert.equal(yOf(-5, 40, 200), 200);
  assert.equal(yOf(50, 40, 200), 0);
  assert.equal(linePoints([0, 20, 40], 40, 300, 200), "0,200 150,100 300,0");
  assert.equal(areaPath([0, 40], 40, 300, 200), "M0,200 L0,200 L300,0 L300,200 Z");
  assert.equal(areaPath([], 40, 300, 200), "");
});

test("yatay eksenin günleri: az günde hepsi, çok günde ilki, sonuncusu ve eşit aralıklılar", () => {
  assert.deepEqual(labelIndexes(0), []);
  assert.deepEqual(labelIndexes(3), [0, 1, 2]);
  assert.deepEqual(labelIndexes(7), [0, 2, 3, 5, 6]);
  assert.deepEqual(labelIndexes(30), [0, 7, 15, 22, 29]);
  assert.deepEqual(labelIndexes(90, 4), [0, 30, 59, 89]);
});

test("ziyaret var mı: toplam ya da günlerden biri", () => {
  assert.equal(hasTraffic({ pageViews: 0, series: [{ pageViews: 0 }] }), false);
  assert.equal(hasTraffic({ pageViews: null, series: [] }), false);
  assert.equal(hasTraffic({ pageViews: 3, series: [] }), true);
  assert.equal(hasTraffic({ pageViews: 0, series: [{ pageViews: 0 }, { pageViews: 1 }] }), true);
});
