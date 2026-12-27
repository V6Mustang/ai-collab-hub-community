using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

// One fixed Windows kit. No user-specified URL, path, code, port or model prompt.
// A verified publication is installed beside prior builds. Never replace them.
internal static class TownLink {
    const string Top="AI协作中心";
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=32768};
    static readonly Dictionary<string,object> Reply=new Dictionary<string,object>();
    static string BaseDir {get{return Path.Combine(TownNode.Root,"Packages",BuildMeta.Preview+"-"+BuildMeta.Zip.Substring(0,16));}}
    static string App {get{return Path.Combine(BaseDir,Top);}}
    sealed class Issue:Exception {public Issue(string code):base(code){}}
    static void Need(bool yes,string code){if(!yes)throw new Issue(code);}
    static bool Exists(string file){
        try{return (File.GetAttributes(file)&FileAttributes.ReparsePoint)==0?true:RejectLink();}
        catch(FileNotFoundException){return false;}
        catch(DirectoryNotFoundException){return false;}
    }
    static bool RejectLink(){throw new Issue("UNSAFE_PATH");}
    static bool DirectoryAt(string dir,bool create){
        string full=Path.GetFullPath(dir),parent=Path.GetPathRoot(full);
        Need(TownNode.Absolute(full)&&String.Equals(full,dir,StringComparison.OrdinalIgnoreCase),"UNSAFE_PATH");
        foreach(string part in full.Substring(parent.Length).Split('\\')){
            parent=Path.Combine(parent,part);
            if(!Exists(parent)){
                if(!create)return false;
                Directory.CreateDirectory(parent);
            }
            Need(Exists(parent)&&Directory.Exists(parent),"UNSAFE_PATH");
        }
        return true;
    }
    static string EntryName(ZipArchiveEntry e){
        string name=e.FullName;
        Need(name.StartsWith(Top+"/",StringComparison.Ordinal)&&name.IndexOf('\\')<0&&
             !Regex.IsMatch(name,@"[:*?""<>|\x00-\x1f]")&&e.Length>=0&&e.Length<=33554432,"INVALID_KIT");
        foreach(string part in name.Split('/')){
            Need(part.Length>0&&part.Length<=128&&part.TrimEnd(' ','.')==part&&
             !Regex.IsMatch(part,@"^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(\..*)?$",RegexOptions.IgnoreCase),"INVALID_KIT");
        }
        return name.Replace('/','\\');
    }
    static HashSet<string> Index(ZipArchive kit){
        var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long total=0;
        foreach(var e in kit.Entries){
            string name=EntryName(e);
            Need(names.Add(name)&&(total+=e.Length)<=134217728,"INVALID_KIT");
            Need(Path.Combine(BaseDir,name).Length<248,"PATH_TOO_LONG");
        }
        Need(names.Count==BuildMeta.Entries&&names.Contains(Top+@"\town-go.cjs")&&names.Contains(Top+@"\打开协作小镇.exe"),"INVALID_KIT");
        return names;
    }
    static void OnlyExpected(string dir,string root,HashSet<string> names){
        foreach(string path in Directory.GetFileSystemEntries(dir)){
            Need(Exists(path),"UNSAFE_PATH");
            string relative=path.Substring(root.Length+1);
            if(Directory.Exists(path)){
                Need(names.ExistsUnder(relative+"\\"),"MODIFIED_INSTALL");
                OnlyExpected(path,root,names);
            }else Need(names.Contains(relative),"MODIFIED_INSTALL");
        }
    }
    static bool ExistsUnder(this HashSet<string> names,string prefix){
        foreach(string name in names)if(name.StartsWith(prefix,StringComparison.OrdinalIgnoreCase))return true;
        return false;
    }
    static void Verify(ZipArchive kit,string root,HashSet<string> names){
        // No untracked JS resolution paths, junctions or replaced app files.
        var allowed=new HashSet<string>(names,StringComparer.OrdinalIgnoreCase);
        allowed.Add(Top+@"\本地工具\Antigravity\agy.exe");
        OnlyExpected(root,root,allowed);
        foreach(var e in kit.Entries){
            string path=Path.Combine(root,EntryName(e));
            Need(Exists(path)&&File.Exists(path)&&new FileInfo(path).Length==e.Length,"MODIFIED_INSTALL");
            using(var file=File.OpenRead(path))using(var src=e.Open())
                Need(TownNode.Hash(file)==TownNode.Hash(src),"MODIFIED_INSTALL");
        }
    }
    static void Place(ZipArchive kit,HashSet<string> names){
        string parent=Path.GetDirectoryName(BaseDir);
        DirectoryAt(parent,true);
        string stage=Path.Combine(parent,"new-"+Guid.NewGuid().ToString("N").Substring(0,14));
        Need(!Exists(stage),"BUSY");
        DirectoryAt(stage,true);
        foreach(var e in kit.Entries){
            string path=Path.Combine(stage,EntryName(e));
            DirectoryAt(Path.GetDirectoryName(path),true);
            using(var file=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            using(var input=e.Open())input.CopyTo(file);
        }
        // A sync client or file scanner can briefly block a Windows directory
        // rename. Only retry that operation, with an unchanged, verified source
        // and absent destination. No retry can launch the app or send work.
        int[] pauses={30,80,160,320,640};
        for(int attempt=0;;attempt++){
            Need(DirectoryAt(stage,false)&&!Exists(BaseDir),"INSTALL_TARGET_CHANGED");
            Verify(kit,stage,names);
            try{Directory.Move(stage,BaseDir);Reply["moveRetries"]=attempt;break;}
            catch(Exception ex){
                int error=ex.HResult&65535;
                if(!(ex is IOException||ex is UnauthorizedAccessException)||
                   (error!=5&&error!=32&&error!=33))throw;
                Need(attempt<pauses.Length,"INSTALL_FOLDER_BUSY");
                Thread.Sleep(pauses[attempt]);
            }
        }
        Need(DirectoryAt(BaseDir,false),"INSTALL_TARGET_CHANGED");
    }
    // The Microsoft trust provider verifies the pinned Node.js executable.
    // No interactive Windows prompt, custom trust store or PowerShell script.
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct WinFile {public int size;[MarshalAs(UnmanagedType.LPWStr)] public string path;public IntPtr handle,subject;}
    [StructLayout(LayoutKind.Sequential)]
    struct WinTrust {
        public int size;public IntPtr policy,client;public int ui,revoke,choice;
        public IntPtr file;public int action;public IntPtr state,url;public int flags,context;
    }
    [DllImport("wintrust.dll",ExactSpelling=true)]
    static extern int WinVerifyTrust(IntPtr window,ref Guid policy,ref WinTrust data);
    static bool Signed(string path){
        var f=new WinFile{size=Marshal.SizeOf(typeof(WinFile)),path=path};
        var data=new WinTrust{size=Marshal.SizeOf(typeof(WinTrust)),ui=2,choice=1,file=Marshal.AllocHGlobal(f.size)};
        var policy=new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");
        Marshal.StructureToPtr(f,data.file,false);
        try{return WinVerifyTrust(new IntPtr(-1),ref policy,ref data)==0;}
        finally{Marshal.DestroyStructure(data.file,typeof(WinFile));Marshal.FreeHGlobal(data.file);}
    }
    static string InstallRuntime(){
        string dest=TownNode.Portable,folder=Path.GetDirectoryName(dest);
        DirectoryAt(folder,true);
        Need(!Exists(dest),"RUNTIME_CONFLICT");
        string tmp=Path.Combine(folder,"node-"+Guid.NewGuid().ToString("N")+".exe");
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        var req=(HttpWebRequest)WebRequest.Create(TownNode.Url);
        req.AllowAutoRedirect=false;req.Timeout=90000;req.ReadWriteTimeout=90000;
        using(var response=(HttpWebResponse)req.GetResponse()){
            Need(response.StatusCode==HttpStatusCode.OK&&response.ContentLength==TownNode.Bytes,"RUNTIME_DOWNLOAD_FAILED");
            using(var input=response.GetResponseStream())
            using(var outFile=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                byte[] data=new byte[81920];int n,total=0;
                while((n=input.Read(data,0,data.Length))>0){
                    Need((total+=n)<=TownNode.Bytes,"RUNTIME_DOWNLOAD_FAILED");outFile.Write(data,0,n);
                }
                Need(total==TownNode.Bytes,"RUNTIME_DOWNLOAD_FAILED");
            }
        }
        Need(TownNode.Pinned(tmp)&&Signed(tmp),"RUNTIME_NOT_VERIFIED");
        DirectoryAt(folder,false);File.Move(tmp,dest);
        Need(TownNode.Pinned(dest)&&TownNode.Find()==dest,"RUNTIME_NOT_VERIFIED");
        return dest;
    }
    // Do not pass any harness handles to the long-lived window. A caller
    // capturing JSON must see EOF while the actual town stays open.
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Startup {
        public int size;
        public IntPtr reserved,desktop,title;
        public int x,y,w,h,cols,rows,attr,flags;
        public short show,extra;
        public IntPtr data,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct ProcessInfo {public IntPtr process,thread;public int pid,tid;}
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern bool CreateProcessW(string exe,StringBuilder command,IntPtr pa,IntPtr ta,
        bool inherit,uint flags,IntPtr env,string dir,ref Startup startup,out ProcessInfo info);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);
    static void OpenTown(){
        Mutex active;
        if(Mutex.TryOpenExisting(@"Local\V6Studio_CommunityTown",out active)){
            active.Dispose();return;
        }
        // Both the app and attach need this folder on first use.
        DirectoryAt(Path.Combine(TownNode.Root,"Town"),true);
        string exe=Path.Combine(App,"打开协作小镇.exe");
        var startup=new Startup{size=Marshal.SizeOf(typeof(Startup))};
        ProcessInfo info;
        Need(CreateProcessW(exe,new StringBuilder("\""+exe+"\" --assistant"),IntPtr.Zero,IntPtr.Zero,
                false,0x08000000,IntPtr.Zero,App,ref startup,out info),"START_FAILED");
        CloseHandle(info.thread);
        CloseHandle(info.process);
        Reply["startedNow"]=true;
    }
    static Dictionary<string,object> Run(string node,bool tool){
        string code=tool?"GOOGLE_SETUP_FAILED":"CONNECTION_FAILED";
        var start=new ProcessStartInfo(node,tool?"town-setup.cjs --install-approved":"town-go.cjs attach"){
            WorkingDirectory=App,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
        };
        foreach(string name in new[]{"NODE_OPTIONS","NODE_PATH","NODE_REPL_EXTERNAL_MODULE","NODE_EXTRA_CA_CERTS","NODE_TLS_REJECT_UNAUTHORIZED"})
            start.EnvironmentVariables.Remove(name);
        using(var proc=Process.Start(start)){
            proc.StandardInput.Close();
            var stdout=proc.StandardOutput.ReadToEndAsync();
            var stderr=proc.StandardError.ReadToEndAsync();
            if(!proc.WaitForExit(tool?530000:105000)){
                try{proc.Kill();}catch(InvalidOperationException){}
                throw new Issue("CHECK_TIMEOUT");
            }
            var output=stdout.Result.Trim();
            if(proc.ExitCode!=0){
                string detail=stderr.Result;
                if(detail.Contains("No matching town instance"))throw new Issue("CHECK_RUNNING_TOWN");
                if(detail.Contains("No matching town"))throw new Issue(Reply.ContainsKey("startedNow")?"TOWN_NOT_READY":"CHECK_RUNNING_TOWN");
                if(detail.Contains("CLI_CHECKSUM_MISMATCH")||detail.Contains("WRONG_CLI_FILE"))throw new Issue("CHECK_GOOGLE_TOOL");
                throw new Issue(code);
            }
            var result=Json.Deserialize<Dictionary<string,object>>(output);
            Need(result!=null&&result.ContainsKey(tool?"ready":"connected")&&Object.Equals(result[tool?"ready":"connected"],true),code);
            return result;
        }
    }
    static void Action(string[] args){
        var options=new HashSet<string>(args,StringComparer.Ordinal);
        string cmd=args.Length>0?args[0]:"plan";
        bool plan=cmd=="plan",install=cmd=="install",prepare=cmd=="prepare",runtime=cmd=="runtime";
        bool allowRuntime=options.Remove("--allow-runtime"),google=options.Remove("--allow-google");
        Need(args.Length==0||((plan||install||prepare||runtime)&&args.Length==1+(allowRuntime?1:0)+(google?1:0)&&
          options.Count==1&&options.Contains(cmd)&&(!plan||args.Length==1)&&(!google||install)&&(!runtime||allowRuntime)),"USAGE");
        Reply["action"]=cmd;
        Need(Environment.Is64BitOperatingSystem&&Environment.Is64BitProcess&&IntPtr.Size==8,"WINDOWS_X64_REQUIRED");
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("TownKit")){
            Need(stream!=null&&stream.Length==BuildMeta.Size&&TownNode.Hash(stream)==BuildMeta.Zip,"INVALID_KIT");
            stream.Position=0;
            using(var kit=new ZipArchive(stream,ZipArchiveMode.Read,false,Encoding.UTF8)){
                var names=Index(kit);
                Reply["verifiedKit"]=BuildMeta.Zip;Reply["entries"]=names.Count;
                DirectoryAt(Path.GetDirectoryName(TownNode.Portable),false);
                string node=TownNode.Find();
                Reply["runtime"]=new{source=TownNode.Url,bytes=TownNode.Bytes,sha256=TownNode.Pin};
                if(node==null&&allowRuntime)node=InstallRuntime();
                Reply["node"]=node;
                if(runtime)return;
                bool existing=DirectoryAt(BaseDir,false);
                Reply["appDir"]=App;Reply["launcher"]=Path.Combine(App,"打开协作小镇.exe");
                Reply["agentGuide"]=Path.Combine(App,"TOWN_START.md");
                if(existing)Verify(kit,BaseDir,names);
                Reply["installed"]=existing;
                Reply["googleToolPresent"]=existing&&File.Exists(Path.Combine(App,@"本地工具\Antigravity\agy.exe"));
                if(plan){Reply["next"]=node==null?"ASK_RUNTIME":existing?"RECONNECT":"INSTALL";return;}
                Need(node!=null,"ASK_RUNTIME");
                if(!existing)Place(kit,names);
                Reply["installed"]=true;Reply["reused"]=existing;
                if(prepare){Reply["next"]="CONNECT";return;}
                if(google){
                    var result=Run(node,true);
                    Reply["googleToolPresent"]=true;Reply["googleInstalledNow"]=result["installedNow"];
                }
                OpenTown();
                var report=Run(node,false);
                Need(Object.Equals(report["dispatches"],0),"CONNECTION_FAILED");
                foreach(string key in new[]{"url","englishUrl","codex","codexReady","claudeReady","geminiReady","teamReady","busy","mode","next"})
                    Reply[key]=report[key];
                Reply["connected"]=true;
            }
        }
    }
    public static int Main(string[] args){
        Console.OutputEncoding=new UTF8Encoding(false);
        Reply["preview"]=BuildMeta.Preview;Reply["connected"]=false;Reply["dispatches"]=0;
        try{
            bool acquired;
            using(var mutex=new Mutex(true,@"Local\V6Studio_CommunityTownLink",out acquired)){
                Need(acquired,"BUSY");Action(args);
            }
            Reply["ok"]=true;
        }catch(Issue ex){Reply["error"]=ex.Message;}
        catch(WebException){Reply["error"]="RUNTIME_DOWNLOAD_FAILED";}
        catch(UnauthorizedAccessException){Reply["error"]="CHECK_USER_DIRECTORY";}
        catch(PathTooLongException){Reply["error"]="PATH_TOO_LONG";}
        catch(IOException ex){Reply["error"]="CHECK_FILE_ACCESS";Reply["fileCode"]=ex.HResult&65535;}
        catch(Exception){Reply["error"]="CHECK_FILES_AND_RUNTIME";}
        bool failed=Reply.ContainsKey("error");
        if(failed)Reply["ok"]=false;
        Console.WriteLine(Json.Serialize(Reply));
        return failed?2:0;
    }
}
