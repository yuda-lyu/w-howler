# 現況

本檔只記現況,過程見 `sgud/exp/experience.md`,規則見 `sgud/rule/rulebook.md`.

## 功能

| 功能 | 狀態 | 規則 | 測試 |
|---|---|---|---|
| 播放、換曲、停止、播畢、失敗之收尾 | 完成 | R1、R2、R3 | `unit-session`、`unit-browser-play` |
| `error` 事件之內容 | 完成 | R4 | `unit-session`、`unit-browser-play` |
| 進度(`getSeek`、`refresh`)與跳轉 | 完成 | R5 | `unit-progress`、`unit-browser-play` |
| 延後發出之 `refresh`、`error` 之持有與取消 | 完成 | R1、R2、R4、R5 | `unit-session`、`unit-progress` |
| `play` 之輸入檢測 | 完成 | R6 | `unit-session` |
| 監聽函數失敗之隔離 | 完成(wsemi `evEmit`) | R7 | `unit-listener` |
| 暫停、續播只用一個聲音;不同網域或連線中斷者以 HTML5 播放 | 完成 | R8 | `unit-session`、`unit-browser-play` |
| 示範(`web.html`、README)與程式相符 | 完成 | R9 | `unit-example` |

## 已知缺口與待辦

- 已知界限見規則帳本 L1～L4.
- 瀏覽器檔因帶入 wsemi 之事件派發與診斷輸出,壓縮後約由 12 KB 增為 36 KB.

## 最近一次驗證

跳轉與暫停、續播之次序(2026-12-31;howler 2.2.4、eventemitter3 5.0.4、wsemi 1.9.132、Node 26.15.1、Chromium 159):對象為晚於 1.0.52 之版本,行為改變見 README〈Breaking changes〉.

- 改動:跳轉與播放之完成以工作階段記錄(`busy`、`seeking`、`at`、`nSeek`),前一動作完成前之跳轉與暫停中之跳轉只記下位置;播畢而 `end` 未送達時位置為時長.
- 全套 227 案通過(含真瀏覽器 28 案,無 pending);改動行之機械變異 95 項,無存活(判殺 80,逾時偵測 15).
- 真瀏覽器隨機順序(跳轉、暫停、續播 8 步,間隔 0～12 毫秒)三組種子、兩種播放方式各 240 次,位置與是否前進皆符合最後之要求;1.0.52 於 HTML5 之 40 次中 13 次不符.
