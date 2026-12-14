# V0.5.33 開發備份（2026-12-14）
承接 DEVELOPMENT_PROGRESS_BACKUP_2026-10-13.md（V0.5.32）與交接檔。正式倉庫 my-shift-2040 V8.1.8 未修改；Firebase 規則未發布/未修改；未操作真實班表/記事資料。
## 本版修正
1. 月份左右鍵：右 +1 月、左 -1 月（含跨年），左鍵不回本月，「今天」才回本月。測試版原程式已正確，新增回歸測試鎖定。
2. 跨日夜切換月份的上班區塊：`shift()` 改以區塊第一天月份決定整個區塊早/夜班，上完該區塊、下一區塊才切換。例 B 班 2027-06-30 與 07-01 同為夜班（提醒 17:50），07-04/05 早班。
## 檔案
app-v041.html（固定入口）、app-v0533.html（快照，與入口一致）、sw.js（快取 v0533 並加入快照）、version.json（0.5.33 / 2026-12-14）、tests/note-event/test-month-shift.cjs（新增 21 項）、tests/note-event/README.md（V0.5.33 紀錄）。manifest id/start_url 維持 ./app-v041.html。
## 測試（本次實際執行）
新 21 + integrated 43 + tabs 15 + appearance 15 + audit 11 + verify-sync 11 + verify-timeout 9 = 125 項通過。規則 22 + SDK 4 因本機無 Java 未重跑（同步/規則未改）。
## 仍待
iPhone 實機確認月份左右鍵與 2027/7 班別顯示；真實雙裝置合併/衝突驗收；Firebase 線上規則核對；原生背景/鎖屏響鈴與上架未完成。
