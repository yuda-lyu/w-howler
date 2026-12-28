# 現況

本檔只記現況,過程見 `sgud/exp/experience.md`,規則見 `sgud/rule/rulebook.md`.

## 功能

| 功能 | 狀態 | 規則 | 測試 |
|---|---|---|---|
| 播放、換曲、停止、播畢、失敗之收尾 | 完成 | R1、R2、R3 | `unit-session`、`unit-browser-play` |
| `error` 事件之內容 | 完成 | R4 | `unit-session`、`unit-browser-play` |
| 進度(`getSeek`、`refresh`)與跳轉 | 完成 | R5 | `unit-progress`、`unit-browser-play` |
| `play` 之輸入檢測 | 完成 | R6 | `unit-session` |
| 監聽函數失敗之隔離 | 完成(wsemi `evEmit`) | R7 | `unit-listener` |
| 暫停、續播只用一個聲音;不同網域或連線中斷者以 HTML5 播放 | 完成 | R8 | `unit-session`、`unit-browser-play` |

## 已知缺口與待辦

- 已知界限見規則帳本 L1～L3;沒有待辦.
- 瀏覽器檔因帶入 wsemi 之事件派發與診斷輸出,壓縮後約由 12 KB 增為 36 KB.

## 最近一次驗證

- hw1759(2026-12-29;howler 2.2.4、eventemitter3 5.0.4、Node 26.15.1、Chromium 159):修正外審發現,對象為晚於 1.0.50 之版本,行為改變見 README〈Breaking changes〉.
- 同日主控續改:依賴 wsemi(R7)、`w-playwright` 列為開發依賴、R8.全套 143 案通過(含真瀏覽器 17 案,無 pending);R7、R8 之改動 22 項逐項改回皆轉紅;有效輸入之新舊對拍 410 情境事件與狀態相同.
