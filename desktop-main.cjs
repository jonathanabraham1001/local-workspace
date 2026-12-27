const { app, BrowserWindow, Menu, session } = require("electron");
const path = require("node:path");
app.setPath("userData", path.join(__dirname, "state", "electron-profile"));
app.commandLine.appendSwitch("disable-background-networking");
let window;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (window) { window.restore(); window.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_, __, callback) => callback(false));
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const url = new URL(details.url);
      callback({ cancel: !["localhost","127.0.0.1"].includes(url.hostname) && !["data:","about:"].includes(url.protocol) });
    });
    window = new BrowserWindow({width:1440,height:920,minWidth:960,minHeight:650,backgroundColor:"#171b20",webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
    window.webContents.setWindowOpenHandler(() => ({action:"deny"}));
    window.webContents.on("will-navigate", (event, url) => { if (new URL(url).origin !== "http://127.0.0.1:43118") event.preventDefault(); });
    window.loadURL("http://127.0.0.1:43118/");
  });
  app.on("window-all-closed", () => app.quit());
}
