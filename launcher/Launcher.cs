using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Drawing;

internal static class Launcher {
    [STAThread]
    private static void Main(string[] args) {
        Application.EnableVisualStyles();
        string root = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string hash;
        using (var sha = SHA256.Create()) hash = BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(root))).Replace("-", "").Substring(0, 12);
        bool created;
        using (var mutex = new Mutex(true, "Local\\PaintRushLauncher-" + hash, out created)) {
            if (!created) { MessageBox.Show("Paint Rush를 준비하고 있습니다. 잠시 기다려 주세요.", "Paint Rush"); return; }
            string runtime = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PaintRush");
            string state = Path.Combine(runtime, "projects", hash);
            Directory.CreateDirectory(state);
            string script = Path.Combine(state, "bootstrap.ps1");
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("bootstrap.ps1"))
            using (var reader = new StreamReader(stream, Encoding.UTF8)) File.WriteAllText(script, reader.ReadToEnd(), new UTF8Encoding(true));
            string status = Path.Combine(state, "status.txt");
            File.WriteAllText(status, "Paint Rush를 준비합니다...", Encoding.UTF8);
            bool noBrowser = Array.IndexOf(args, "--no-browser") >= 0;
            bool check = Array.IndexOf(args, "--check") >= 0;
            var form = new Form { Text = "Paint Rush", Width = 460, Height = 165, StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false };
            var label = new Label { Left = 24, Top = 22, Width = 395, Height = 44, Text = "Paint Rush를 준비합니다...", Font = new Font("Malgun Gothic", 10) };
            var bar = new ProgressBar { Left = 24, Top = 79, Width = 395, Height = 14, Style = ProgressBarStyle.Marquee };
            form.Controls.Add(label); form.Controls.Add(bar);
            Process process = null;
            var timer = new System.Windows.Forms.Timer { Interval = 300 };
            timer.Tick += delegate {
                try { if (File.Exists(status)) label.Text = File.ReadAllText(status, Encoding.UTF8).Trim(); } catch (IOException) { }
                if (process == null || !process.HasExited) return;
                timer.Stop();
                if (process.ExitCode != 0 && !noBrowser && !check) {
                    MessageBox.Show("실행 준비를 완료하지 못했습니다.\n\n" + label.Text + "\n\n로그: " + state, "Paint Rush", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                Environment.ExitCode = process.ExitCode;
                process.Dispose(); form.Close();
            };
            form.Shown += delegate {
                try {
                    string powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
                    var info = new ProcessStartInfo(powershell, "-NoLogo -NoProfile -ExecutionPolicy Bypass -File \"" + script + "\" -Root \"" + root + "\"" + (noBrowser ? " -NoBrowser" : "") + (check ? " -CheckOnly" : ""));
                    info.UseShellExecute = false; info.CreateNoWindow = true; info.WindowStyle = ProcessWindowStyle.Hidden;
                    // A launcher started by pwsh may inherit PS7-only module paths.
                    info.EnvironmentVariables["PSModulePath"] = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "Modules")
                        + ";" + Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "WindowsPowerShell", "Modules");
                    process = Process.Start(info); timer.Start();
                } catch (Exception e) { MessageBox.Show(e.Message, "Paint Rush"); Environment.ExitCode = 1; form.Close(); }
            };
            // Closing this small progress window does not kill DB/server processes.
            Application.Run(form);
            timer.Dispose(); form.Dispose();
        }
    }
}
