@echo off
rem Opens only the /webhook/ part of n8n to the internet.
ngrok http 5678 --traffic-policy-file D:\policy.yaml
pause
