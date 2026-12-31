@echo off
rem Starts n8n. Change the two folders and the address to your own.
set N8N_USER_FOLDER=D:\n8n-data
set GENERIC_TIMEZONE=Asia/Karachi
set N8N_WEBHOOK_URL=https://YOUR-ADDRESS/
set N8N_EDITOR_BASE_URL=http://localhost:5678
set N8N_PROXY_HOPS=1
fnm exec --using=24 cmd /c "D:\n8n\n8n.cmd start"
pause
