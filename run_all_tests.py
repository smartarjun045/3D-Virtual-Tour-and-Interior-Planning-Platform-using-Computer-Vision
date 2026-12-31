"""Offline backend contracts plus the frontend production build; no paid API calls."""
import os
import subprocess
import sys

if __name__ == "__main__":
    commands = [
        [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-p", "test_*.py"],
        ["node", "tests/wall-segments.mjs"],
        ["npm.cmd" if os.name == "nt" else "npm", "run", "build"],
    ]
    for command in commands:
        subprocess.run(command, check=True)
