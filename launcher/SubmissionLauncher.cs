using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class SubmissionLauncher
{
    [STAThread]
    static void Main()
    {
        string folder = AppDomain.CurrentDomain.BaseDirectory;
        try
        {
            Process.Start(new ProcessStartInfo(Path.Combine(folder, "Paint-Rush-Server.exe"), "--open")
            {
                WorkingDirectory = folder,
                UseShellExecute = true
            });
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Paint Rush", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
