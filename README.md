# Code Ally

**[Install Code Ally for Windows](https://github.com/jonathanabraham1001/local-workspace/releases/latest/download/Code-Ally-Setup.exe)** · **[Download ZIP](https://github.com/jonathanabraham1001/local-workspace/releases/latest/download/Code-Ally-Windows.zip)** · [Releases and checksums](https://github.com/jonathanabraham1001/local-workspace/releases)

Download **Code-Ally-Setup.exe**, open it and read the prompts. This unsigned Windows installer extracts its bundled source, asks before installing dependencies and creates separate Code Ally and Ally Pilot desktop shortcuts. Windows may warn about an unknown publisher. Check the release SHA-256 before running. For the source ZIP instead, follow these steps.

1. Download the ZIP and choose **Extract All** in File Explorer.
2. Double-click **Install Code Ally.cmd** and type **YES**. Keep the setup window open while it downloads the tools and model.
3. Open **Code Ally** from your desktop. Choose **General chat**, or create a disposable project and ask the assistant to change a heading.

Use Windows 11 x64 with Edge and Windows Package Manager. Allow 12 GB free space and an internet connection for setup. Windows may request approval for missing prerequisites. The setup script is unsigned and available for inspection in [Install.ps1](Install.ps1). Your projects and chats stay on your PC. To retry setup, run the same installer again.

A Windows coding workspace with saved chats, scoped Git repository editing, local model selection, static previews, test output, Playwright MCP and Agent Desktop. This is an experimental source release. Use disposable projects first.

## Ally Pilot 0.14 · Standalone desktop assistant

The mic starts on and turns green when listening. Click Mic on to switch it off. Speak reopens it. Pause briefly to submit. Review uncertain transcripts and keep sensitive information out of earshot. A spoken stop can interrupt supported jobs. Commands already delivered to another app may finish.

Pilot uses bounded workflows. An optional local Qwen 3.5 4B classifier matches some paraphrases to existing actions. It cannot generate arbitrary OS commands. Try the following on Windows 11 with English controls.

- **Open a new Notepad tab and type AI next prompt**. Then ask **Read the visible Notepad tab**. Keep only the intended tab in front. Text is verified between batches.
- **Draw a house in Paint**. Keep the mouse free during the 25 strokes. Switching windows can interrupt the drawing.
- **Search Wikipedia for Mars**, then **click the first link**. **In Edge, open Google Maps** or **Open Brave and search for online games**. Web tasks use temporary browser sessions. Public queries go to the requested sites. Human verification stays manual. **Open Brave and play 2048** attempts a short single-player demo.
- **Stack two boxes in Blender**, **Draw chess in Word**, or **Write a palindrome program in C and Python**. These examples use built-in local scripts and templates. The output folder is %LOCALAPPDATA%/AllyPilot/Projects. The C example requires the optional Zig compiler. Word and Blender are separate installations.


Pilot marks pointer activity with green rings and a green arrow. The original Windows cursor stays visible. Try these commands on Windows 11 with English controls.

- **Open Calculator and calculate 37 × 24** starts a fresh calculation and checks the displayed result.
- **Open Notepad and type Hello, world!** types into a fresh tab. Save it to keep your work. Existing documents are left alone.
- **Draw a circle in Paint** selects Oval in a new Paint window, drags and checks the outline. Keep the toolbar visible and leave the mouse free.
- **Search Google for solar energy** asks before searching in a temporary Chrome profile. Google may require human verification. Add **in regular Chrome** to request your normal profile after confirmation. **Open Wikipedia in isolated Firefox** opens a restricted page.
- During a spoken Calculator, Paint or Notepad workflow, Pilot listens locally for stop, pause or cancel. An input already delivered may finish. Other instructions wait until the next turn. This is speech recognition, not speaker authentication.
- Optional [Piper](https://github.com/OHF-Voice/piper1-gpl) replies use a separate local Python environment. Review the [Lessac voice model card and dataset terms](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/lessac/medium/MODEL_CARD) before installing. Weights are downloaded separately.

Open **Ally Pilot** from its own desktop shortcut or the compass in Code Ally. You can close either app independently. Allow microphone access for offline voice, or click the green flower to type. Drag to reposition. Click the square to close. Windows or an installer can continue actions already started.

- **Move my mouse 200 pixels right** or **move the pointer to the center**. Move it yourself to interrupt. For an accessible app try **In Calculator, click Seven**. Review the proposed action.
- **Open Gmail for name@example.com in Chrome** asks before handing the address to Google. Check the selected account yourself. Pilot cannot switch Chrome profiles or verify sign-in.
- **Install VLC** or **Install Publisher.Package** requires approval. WinGet uses the online winget catalog. Verify the exact ID and any publisher or license prompts before accepting.
- **MP4** opens a local picker for FFmpeg editing. It does not operate the CapCut timeline.
- Run the routing checks with `node --test native.test.cjs`.

Speech is transcribed on this PC. The default hands-free mode acts after a pause and can listen again after an answer. Each capture lasts up to 30 seconds. Local voice playback depends on a compatible installed English voice. Turn off automatic action, spoken replies or follow-up listening in More controls. Check what Ally heard. Transcription may be inaccurate. Keep private details out of the microphone and screen preview.

- **Open the browser** starts normal Google Chrome. **Open Brave** starts normal Brave. These launches use your normal settings. Browser automation runs separately in temporary profiles.
- **Open Paint and draw a diagram of how rain forms.** The local model proposes ordered stages. Ally draws a PNG, saves it under state/diagrams and opens it in Microsoft Paint for editing.
- **Open Blender and animate a spinning gold ring for two seconds.** Creates a new scene in a fresh Blender window. The scene script checks camera margins across the animation, adjusts framing, moves the pointer to the subject if Blender has focus, saves the editable scene and starts playback. A separate background process renders the video. Try “Make it blue” or “Slow it down” after completion. These create new versions. Use the results folder button to find the MP4 and .blend. Current objects are rings, cubes and crystals.
- **Open CapCut and edit a video.** Confirm the editor launch. Under Details select a local MP4 and describe the cut. Ally can trim, mute, mirror and apply grayscale using FFmpeg. CapCut timeline operations and automatic import are not supported. CapCut is optional third-party software with its own privacy settings.
- **What did we just discuss?** Short conversation history stays in the current Pilot session. Replies cannot execute arbitrary code.

Stop prevents later steps and cancels an active render. It cannot undo an input or close an already opened app. Use a disposable window for automation. The visible Blender flow uses a trusted Python scene builder rather than generating scripts from speech. New files use separate job folders and never overwrite existing project files.

## Advanced desktop controls

1. Choose Details on the expanded flower and select a visible application. Keep it unobstructed. Choose **Observe window before and after actions** for snapshots. Avoid sensitive windows and keep the pointer free.
2. Click the microphone and give one instruction such as “Type Aurora in Title, then click Preview, then click Next.” Check the transcript, target and exact steps before approving. Pilot checks the process and window again, hovers the real pointer, and rechecks the control. Some apps receive the final action through Windows accessibility APIs.
3. If a named button arrives late or moves, Pilot can locate it again up to four times. **Repair rejected text** is opt-in. After a verified rejection the same identified, still-empty field can be set directly once. An ambiguous outcome stops the sequence. There is no automatic repeat of an uncertain click. Sensitive actions can require a second approval. Keep credentials and financial tasks out of automation.
4. **Show screen** opens the system picker for a live local preview. Prefer sharing a single nonsensitive window. **Ask local vision** passes one reduced frame to local Qwen 3.5 4B. Its answer is advisory and never grants permission to click. **Stop screen** or closing Pilot ends capture. Stop cancels queued work but cannot undo actions already delivered.

This is bounded automation. Controls without accessible names, arbitrary drawing canvases, new dialogs and unsupported workflows may require manual intervention. A reported text change is evidence of a change, not proof that the entire goal succeeded.

## Voice workflows

Press the compass and speak, or click the flower and type. More controls includes manual dictation and application selection.

Try these commands individually.

- “Open a browser, then type hello world, then click Preview.” This opens an offline notes page in a temporary browser profile. Copy your notes before the 15-minute timeout.
- “Open Calculator, then calculate 2 plus 3.” Use digits and an English standard Windows Calculator. The result must match the display.
- “Open example.com, then find documentation examples.” Review the hostname. Public mode reads static public HTTPS pages on one host. No site scripts, forms, cookies, query strings or account interactions. Some sites will fail.
- “Mute this video and keep the first second.” Choose a local MP4, plan the edit, then review the settings before rendering.
- “Open Blender.” Paint and Notepad are also supported when installed in the expected Windows location.

These are bounded workflows. A launch request alone does not establish that an app is ready. For other supported desktop controls, select a visible app manually. Protect personal data and check every plan.

## Workspace controls · 0.9

Drag either divider or focus it and use the arrow keys. Double-click to reset. Preview hides the right panel and ⇄ swaps the sides. Drag projects or chats within their group to change the order. Drop supported documents onto the composer to attach them. Right-click a row or use ••• for actions.

The wand proposes a structured brief. Review it before sending. Choose **Shorten original** for a compact draft instead. A bare domain asks for clarification without opening the site.

## Ally Pilot · 0.9

Use **Float** to keep the task visible. Dictation produces a draft for review. To work across two windows, choose both and separate their tasks with “then switch apps”. For example, “Type "Sun" in Title, then click Preview, then switch apps, type "Moon" in Title, then click Next.” Review each window separately. Explicit button and typing instructions can run without inference. Existing field contents require an extra approval.

**Review window** sends a screenshot of the selected window to local Qwen 3.5 4B. Install that model first. Treat its interpretation as an estimate. After-step snapshots are optional. Never select windows with personal information or credentials. **Open Blender** starts a new instance with factory settings and automatic script execution disabled.

Click the compass beside your profile. A task stays on your computer. Use a disposable project and review the plan before approving it.

- **Windows app** lists accessible, visible windows. Choose one and describe up to 12 actions on controls already visible, for example “Type ‘Aurora’ in Title, then click Preview and Next.” Pilot matches controls with a local model, shows the sequence, and checks the window, process and accessible names before each step. A changed or missing control stops the run. Plans expire after five minutes. Stop prevents further steps but cannot undo an input already delivered. Window names, controls and status labels may contain private data. Keep sensitive windows closed.
- **Permissions** apply to the reviewed sequence. Some labels such as Publish or Delete trigger an extra confirmation. These checks use keywords and may miss risks. Never authorize a sequence you would not perform yourself. Use manual control for credentials, billing, accounts and deployments. A delivery receipt does not prove success inside another application. Pilot does not see the whole screen or operate arbitrary canvases.
- **3D motion** uses a fixed Blender script with validated local model settings. Create a rotating cube, crystal or ring in six colors with optional floating motion. Download the editable .blend scene and a 640×360 MP4 at 12 fps. Rendering can take several minutes. Requires Blender 5.x in its default Windows folder or on PATH and FFmpeg on PATH.
- **Edit video** imports an MP4 up to 32 MB for local trimming, muting, mirroring or grayscale export. FFmpeg is required. Keep the original. Studio writes results and frame sequences under state/studio and leaves them there. Save the files from the dialog before starting a new task. Optional media dependencies are not installed automatically.
- **Model controls** beside the microphone explain the active model. Move the slider between Light, Balanced and Deep. Click a model to override Auto.
- **Voice** supports microphone selection in your profile, amplification for quieter input and an improved final Whisper pass. The prompt wand removes filler and checks wording before showing a suggestion. The displayed length is in characters. Review the meaning before sending.
- Delete via the three-dot menu removes an item from the visible library. Files and hidden records remain on this computer. This is not secure erasure.

## New in 0.7

- **Ask Ally** has a model picker beside the microphone. Auto uses Qwen3 8B for coding and technical questions and prefers NVIDIA Nemotron 3 Nano 4B for quick chat when installed, with Qwen3.5 4B and the available local model as fallbacks. Deep chat favors Qwen3 8B. These are routing rules, not a universal accuracy ranking. General chat has no file tools. Choose a project to edit files. Manual choices persist in this app profile. [NVIDIA model and license](https://ollama.com/library/nemotron-3-nano:4b).

- **Offline website copies** work from a prompt such as “Clone https://example.org/”. Confirm the public HTTPS address in Ally. An isolated Firefox session renders the page, collects same-site portfolio and writing routes (up to 50 pages) and writes a new private project. This is a browser-based capture with local interaction helpers, not a generated backend or an independent reconstruction by a language model. Original scripts, forms, external links and account flows are excluded. Dynamic layouts, animations and sites with third-party resources may differ. Only use pages you have permission to copy.
- Left-click a project or chat to select it and reveal its menu. Right-click or use the three dots for the same options. Delete removes the item from the library.
- To build the Windows installer from a clean checkout with Git and .NET Framework, run **.\\Build-Windows.ps1 -OutDir C:\\Temp\\AllyBuild**. The build runs the installer's --check mode.

## New in 0.6

- Toggle the sidebar beside the app name. Expand a project to see its chats or search across all conversations. Use the three-dot menu for pinning, renaming, sharing, opening another window and deleting.
- File options in Open file are local to this app profile. Pin and rename a display label, share text, open another window or remove a file from the picker and restore it later. The underlying paths and repository permissions are unchanged.
- Type a draft and choose the wand to suggest a clearer prompt using the selected local model. Review it before sending. Use the microphone for Whisper dictation. Profile usage includes reported planner and rewrite tokens.
- Deep coding uses the selected local model sequentially for a plan, a critique, and OpenCode execution. Inspect Activity to read the advice, then check Changes and Tests. Planning and review only see the prompt. Only the coding step uses repository tools. Longer runs can take several minutes.
- Models includes optional DeepSeek R1 7B and Qwen2.5 Coder 7B downloads. Suggestions describe intended uses. Model speed and tool reliability depend on your PC. Check a new model in a disposable project first.

## Using the workspace

Find projects and recent chats on the left. Use the middle pane for conversation, changes, tests and tools. Switch between Open file and Live preview on the right. Press **Enter** to send or **Shift+Enter** for a new line.

- Choose **Chat** for quick questions without repository tools. Short standalone greetings in Code mode also go straight to Ollama. Use **Code** for project work.
- Choose a local model beside the microphone. **Models** offers optional downloads with explicit approval and a preload switch to reduce cold starts. Preloading reserves memory. Larger models may use CPU as well as GPU. Actual speed depends on hardware, context and model. Installed models need compatible chat and tool support for coding.
- Drag the effort slider. Light, Balanced and Deep change answer budgets and instructions. Deep requests thinking for supported Qwen chat models. Coding uses OpenCode instructions and configured output limits. The settings persist in this app profile.
- For a fictional portfolio, choose **Portfolio** in a new web project. Describe the person, roles, projects, and preferences. Local Qwen generates structured content and selects the background and accent. A reusable template turns it into a responsive page with expandable case studies, writing and embedded Lilita One and Outfit fonts. Font licenses are included in fonts/ and the exported HTML. The Changes panel abbreviates embedded font data. Use the expand button in Live preview to check the wider layout.
- For a fresh generated project, select **Build page** and describe the site, its content, layout, responsive behavior and interactions. Provide a written brief, as this mode does not fetch URLs. It asks Ollama for a self-contained index.html, validates basic structure and quoted fragment targets, checks for script errors and layout problems in isolated Firefox at 375px and 1280px, retries one invalid draft, then writes only over the unchanged starter and runs its tests. Review the diff and preview before continuing in Code. Generated scripts are untrusted. Keep them in the sandboxed preview. Passing structure tests does not guarantee visual quality or correct interactions.

## What we’re building

The goal is to let a developer steer a coding assistant on a Windows PC, from the first question through a verified change, with local inference and no per-token API bill. You can write code yourself, delegate a specific edit, or pause to review a decision. The workspace puts the conversation, the actual file changes and the running page together so you can judge the result yourself.

## How a request becomes a verified change

1. **Choose the project.** Open Repository registers an existing local Git root in place. You choose editable paths, optional read-only context, a test runner and a preview entry or running loopback development server. The workspace keeps chats and project settings in local state.
2. **Choose how to work.** General chat sends messages and extracted document text directly to Ollama. Code mode starts OpenCode in the selected folder with the chosen local model and scoped tool permissions. The source editor also lets you make changes by hand.
3. **Watch the agent work.** OpenCode sends its model requests to Ollama on loopback. The model proposes tool actions and OpenCode applies its permission rules. The workspace reads JSON events from the CLI, records tool results and displays the answer. A saved session ID lets you steer the next turn. Token counts come from the inference engine or OpenCode when reported.
4. **Check the result independently.** After a code run, the workspace collects a Git diff for the approved files, includes new source files and runs the configured test separately. The Changes and Tests views show the evidence. The preview reloads from the working tree. The diff is cumulative against Git HEAD, so it can also include earlier edits in scope.
5. **Exercise the interface.** Browser mode starts Playwright MCP with a fresh, isolated Firefox profile. Desktop mode uses Vercel Agent Desktop to find the approved Windows window and control by name, focus it and deliver one approved mouse or keyboard action. Check the resulting screen text or application state before treating an action as successful.

### Try it on a disposable project

Ask for a headline change, inspect the changed lines, check the test output and compare the rendered heading in Live preview. Then use Tools to have the isolated browser click a local button and read the resulting status. If an edit fails, use the same chat to give a narrower instruction. Review requests to expand access before granting them.

## Where to inspect the source

- [Workspace UI](public/app.js) handles projects, conversations, attachments, decisions and the preview.
- [Local server](server.cjs) starts runs, saves history, collects diffs and tests, and serves the interface and preview.
- [Integration settings](integrations.cjs) define repository scope, provider selection and tool permissions.
- [Local chat](local-chat.cjs) and [document extraction](extract-document.py) prepare local context and report usage.
- [Desktop control](desktop-control.cjs) resolves the approved target and delivers the permitted action.

## Manual setup for developers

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




## Chat, voice and sharing

Use **New chat** inside a project or **General chat** for everyday questions. Pin a project or conversation to keep it at the top of its list. Open **Profile · Usage** for your display name and actual input/output tokens across saved chats. Earlier turns without usage data are excluded.

Choose the optional Whisper download in setup, or run Install-Voice.ps1 in the installed app folder. The script verifies SHA-256 hashes for [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907) and the [English models](https://huggingface.co/ggerganov/whisper.cpp). Choose **Voice**, allow microphone access and speak. Watch the waveform and draft from base.en, updated every few seconds. **Stop mic** runs small.en on the full recording. Cancel restores the original text. Recording stops after 30 seconds. Audio passes to the local CLI through standard input. Review the final draft before sending.

Use **Share** to review and trim the transcript, then copy it, save Markdown or open the system share sheet where supported. No public link is created.
