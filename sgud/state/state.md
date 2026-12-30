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

wh1870(2026-12-30;howler 2.2.4、eventemitter3 5.0.4、wsemi 1.9.132、Node 26.15.1、Chromium 159):修正外審發現,對象為晚於 1.0.51 之版本,行為改變見 README〈Breaking changes〉.

- 改動:延後發出之 `refresh`、`can not play` 於停止或換曲後不再發;秒數以時長為上限;陣列輸入逐項檢查;沒有原因者不設 `cause`;示範由副檔名取格式並清除計時器.
- 驗收補正:跳轉一併給 howler 聲音代號,秒數恰等於代號者照常跳轉(原不動作).
- 全套 194 案通過(含真瀏覽器 34 案,無 pending);改動逐項改回皆轉紅;機械變異 49 項全數驗出.
- 有效輸入之新舊對拍:替身 1,500 情境、真瀏覽器 10 情境,除上列改動外事件與狀態相同.
