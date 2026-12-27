# Local Workspace

A Windows coding workspace with saved chats, scoped Git repository editing, local model selection, static previews, test output, Playwright MCP and Agent Desktop. This is an experimental source release. Use disposable projects first.

## Windows setup

Install Git, Node.js, Python, Microsoft Edge and Ollama. Clone this repository into a folder named local-workspace. From that folder in PowerShell:

    npm.cmd install -g @opencode/cli@2.6.4 --allow-scripts=@opencode/cli
    npm.cmd install --prefix ../tools @playwright/mcp@0.0.88 agent-desktop@1.4.1
    node ../tools/node_modules/playwright/cli.js install firefox
    python -m pip install --target state/python-deps pypdf
    ollama pull qwen3:8b
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Workspace.ps1

The launcher expects the standard Windows per-user Ollama and npm locations. The workspace uses ports 43118 and 43119 on IPv4 loopback. The launcher opens an independent Edge app profile. The Electron entry point is experimental. Model inference uses local Ollama. Downloads require network access.

## Scope and privacy

Use Open Repository to approve editable paths and a test runner. Only run tests in repositories you trust, since tests execute local code. Review tool permissions and physical desktop inputs carefully. Isolated browser automation can visit explicitly approved sites. Do not paste passwords into chat. Temporary browser placeholders and output redaction are conveniences, not a secure credential vault. Use simulated accounts for testing.

Source files are included here. User projects, model weights, chats, profiles, uploaded files and runtime output are excluded.
