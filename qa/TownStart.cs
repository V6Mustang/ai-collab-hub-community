using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using System.Drawing;

// Native .NET Framework launcher. No batch file, shell commands, shell
// interpolation, package installation, URL arguments or policy changes.
internal static class TownStart {
    private const string Title = "协作小镇 · 社区版 10";
    private static string FindNode() {
        string node=TownNode.Find();
        if(node!=null)return node;
        throw new Exception("需要 64 位 Node.js 24 或更高版本。可请智能体按分享页接入。\nAsk your assistant to set up Node.js 24+ x64 using the project link.");
    }
    [STAThread] public static int Main(string[] args) {
        bool test=args.Length==1&&args[0]=="--verify";
        bool assistant=args.Length==1&&args[0]=="--assistant";
        if(args.Length>0&&!test&&!assistant)return 2;
        try {
            bool created;
            // Community builds have their own data root and lock. Keep the
            // same lock across upgrades so two builds cannot write it at once.
            using(Mutex mutex=new Mutex(true,@"Local\V6Studio_CommunityTown"+(test?"_test":""),out created)){
                if(!created)throw new Exception("独立副本已经打开。请从任务栏的「协作小镇」窗口重新进入。\nThe town is already running. Open it from the taskbar.");
                string dir=AppDomain.CurrentDomain.BaseDirectory;
                if(!File.Exists(Path.Combine(dir,"town-local.cjs")))throw new Exception("请把体验包完整解压后再打开。\nExtract the entire ZIP before opening.");
                var info=new ProcessStartInfo(FindNode(),"town-local.cjs"+(test?" --verify":"")){
                    UseShellExecute=false,WorkingDirectory=dir,RedirectStandardInput=true,RedirectStandardOutput=true,
                    StandardOutputEncoding=Encoding.UTF8,RedirectStandardError=true,StandardErrorEncoding=Encoding.UTF8,
                    CreateNoWindow=true
                };
                foreach(string name in new[]{"NODE_OPTIONS","NODE_PATH","NODE_REPL_EXTERNAL_MODULE","NODE_EXTRA_CA_CERTS","NODE_TLS_REJECT_UNAUTHORIZED"})
                    info.EnvironmentVariables.Remove(name);
                using(Process server=new Process()){
                    server.StartInfo=info;
                    string error="";
                    server.ErrorDataReceived+=(s,e)=>{if(!String.IsNullOrWhiteSpace(e.Data)&&error.Length<500)error+=e.Data+"\n";};
                    server.Start();server.BeginErrorReadLine();
                    string line=server.StandardOutput.ReadLine();
                    if(test){server.WaitForExit();return line=="TOWN_OK"&&server.ExitCode==0?0:3;}
                    if(line==null||!Regex.IsMatch(line,@"^TOWN_READY http://127\.0\.0\.1:[1-9][0-9]{2,4}/\?lang=zh#(new|r-[a-f0-9]{16})$"))
                       throw new Exception("未能启动独立副本。请检查文件是否完整。\n"+error);
                    string url=line.Substring("TOWN_READY ".Length);
                    var address=new Uri(url);
                    if(!address.IsLoopback||(address.Port>=48731&&address.Port<=48733)||address.Port<1024)throw new Exception("地址核验失败。");
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    using(var panel=new Form()){
                        panel.Text=Title+"  ·  AI Collab Hub";
                        panel.FormBorderStyle=FormBorderStyle.FixedDialog;
                        panel.StartPosition=FormStartPosition.CenterScreen;
                        panel.MaximizeBox=false;panel.ClientSize=new Size(530,250);
                        panel.Font=new Font("Microsoft YaHei UI",10);
                        panel.BackColor=Color.FromArgb(255,252,243);
                        panel.ForeColor=Color.FromArgb(23,62,56);
                        panel.AutoScaleDimensions=new SizeF(96,96);
                        panel.AutoScaleMode=AutoScaleMode.Dpi;
                        panel.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                        var heading=new Label{Text="协作小镇已就绪",Font=new Font(panel.Font.FontFamily,15,FontStyle.Bold),AutoSize=true,Location=new Point(23,20)};
                        var tag=new Label{Text="COMMUNITY 10",Font=new Font("Segoe UI",10,FontStyle.Bold),AutoSize=true,ForeColor=Color.FromArgb(32,108,85),Location=new Point(401,27)};
                        var desc=new Label{Text="打开任务，点「在小镇中观看」就能看到大家的进度。\nOpen a task and choose Watch in town to follow your team.",AutoSize=true,Location=new Point(25,64)};
                        var more=new LinkLabel{Text=address.GetLeftPart(UriPartial.Authority),AutoSize=true,LinkColor=Color.FromArgb(14,95,80),Location=new Point(25,115)};
                        var open=new Button{Text="打开工作台",FlatStyle=FlatStyle.Flat,ForeColor=Color.White,BackColor=Color.FromArgb(18,103,84),Bounds=new Rectangle(26,154,158,42)};
                        var english=new Button{Text="Open in English",FlatStyle=FlatStyle.Flat,ForeColor=Color.FromArgb(14,83,67),BackColor=Color.FromArgb(223,244,230),Bounds=new Rectangle(194,154,155,42)};
                        var end=new Button{Text="结束副本  /  Stop",FlatStyle=FlatStyle.Flat,Bounds=new Rectangle(359,154,145,42)};
                        var note=new Label{Text="独立数据目录和随机端口   ·   Separate storage and local port",AutoSize=true,Font=new Font(panel.Font.FontFamily,9),ForeColor=Color.FromArgb(79,101,89),Location=new Point(25,211)};
                        open.FlatAppearance.BorderSize=0;
                        english.FlatAppearance.BorderSize=0;
                        end.FlatAppearance.BorderColor=Color.FromArgb(162,184,170);
                        panel.Controls.AddRange(new Control[]{heading,tag,desc,more,open,english,end,note});
                        EventHandler browse=(s,e)=>{
                            string target=Object.ReferenceEquals(s,english)?url.Replace("?lang=zh#","?lang=en#"):url;
                            try{Process.Start(new ProcessStartInfo(target){UseShellExecute=true});}catch{MessageBox.Show(panel,target,Title);}
                        };
                        if(assistant)panel.WindowState=FormWindowState.Minimized;
                        else panel.Shown+=browse;
                        open.Click+=browse;english.Click+=browse;more.Click+=browse;
                        end.Click+=(s,e)=>panel.Close();
                        panel.FormClosing+=(s,e)=>{
                           if(server.HasExited)return;
                           try{
                             server.StandardInput.WriteLine("close");
                             var answer=server.StandardOutput.ReadLine();
                             if(answer=="TOWN_BUSY"){
                               e.Cancel=true;
                               MessageBox.Show(panel,"仍有任务或信件未完成，请在工作桌核对待办和信箱。副本仍在运行。\nThe town is still running. Check tasks and mail at the desk.",Title);
                             }
                           }catch(IOException){}
                        };
                        Application.Run(panel);
                    }
                }
            }
            return 0;
        }catch(Exception ex){if(!test&&!assistant)MessageBox.Show(ex.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Information);return 1;}
    }
}
