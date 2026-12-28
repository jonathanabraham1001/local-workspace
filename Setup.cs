using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;

internal static class Setup {
  static int Main(string[] args) {
    bool test = args.Length == 1 && args[0] == "--check";
    try {
      string dir = Path.Combine(Path.GetTempPath(), "CodeAlly-" + Guid.NewGuid().ToString("N"));
      Directory.CreateDirectory(dir);
      using (var archive = new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("CodeAlly.zip")))
        archive.ExtractToDirectory(dir);
      var command = new ProcessStartInfo(
        Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
        "-NoProfile -ExecutionPolicy Bypass -File \"Install.ps1\"" + (test ? " -CheckOnly" : ""));
      command.UseShellExecute = false;
      command.WorkingDirectory = dir;
      using (var p = Process.Start(command)) {
        p.WaitForExit();
        if (p.ExitCode != 0 && !test) { Console.WriteLine("Setup stopped. Press Enter to close."); Console.ReadLine(); }
        return p.ExitCode;
      }
    } catch(Exception e) {
      Console.Error.WriteLine(e.Message);
      if (!test) Console.ReadLine();
      return 1;
    }
  }
}
