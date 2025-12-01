#!/bin/bash
# GITHUB REPO CONFIG
REPO_URL="https://github.com/teksan1/sc-downloader-hybrid.git"

cleanup_port() { if command -v fuser >/dev/null 2>&1; then fuser -k 3000/tcp >/dev/null 2>&1; else PID=$(lsof -t -i:3000); if [ ! -z "$PID" ]; then kill -9 $PID; fi; fi; sleep 1; }
clear
IP_ADDR=$(node -e 'const { networkInterfaces } = require("os"); const nets = networkInterfaces(); let ip = "localhost"; for (const name of Object.keys(nets)) { for (const net of nets[name]) { if (net.family === "IPv4" && !net.internal) { ip = net.address; break; } } } console.log(ip);')
PORT="3000"
cleanup_port
echo -e "\033[1;36m╔════════════════════════════════════╗\n║   SC-DL Hybrid v13.2 (Auto-Sync)   ║\n╚════════════════════════════════════╝\033[0m\n"
echo "Select Mode:"
echo "1) 🖥️  Web GUI (Browser Interface)"
echo "2) 💻  Terminal CLI (Text Interface)"
echo "3) 🔄  Force Update (GitHub Sync)"
echo ""
read -p "Option (1/2/3): " choice

if [ "$choice" == "1" ]; then
    echo -e "\n\033[1;32mStarting Web Server...\033[0m"
    echo -e "Local Access:   http://localhost:$PORT"
    echo -e "Network Access: \033[1;36mhttp://$IP_ADDR:$PORT\033[0m"
    echo ""
    HOST_IP=$IP_ADDR node server.js --gui
elif [ "$choice" == "3" ]; then
    echo -e "\033[1;33m🔄 Synchronizing with GitHub...\033[0m"
    if [ ! -d ".git" ]; then
        echo "Initializing Git repo..."
        git init
        git remote add origin $REPO_URL
    fi
    git fetch --all
    git reset --hard origin/main
    echo -e "\033[1;34m📦 Updating Dependencies...\033[0m"
    npm install
    echo -e "\033[1;32m✅ Update Complete! Restarting...\033[0m"
    sleep 2
    bash launch.sh
else
    echo -e "\n\033[1;33mStarting CLI...\033[0m"
    node server.js --cli
fi
