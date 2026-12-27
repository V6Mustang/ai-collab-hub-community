using System;
using System.IO;
using System.Security.Cryptography;
using System.Diagnostics;
using System.Text.RegularExpressions;

// Same resolution rules for the visible launcher and the one-file installer.
// No probing by running arbitrary binaries. Relative PATH entries are ignored.
internal static class TownNode {
    internal const string Version="24.24.0";
    internal const string Url="https://nodejs.org/dist/v"+Version+"/win-x64/node.exe";
    internal const int Bytes=91081032;
    internal const string Pin="48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e";
    internal static string Root {
        get {
            string local=Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if(!Absolute(local)||!Directory.Exists(local))throw new IOException("LOCAL_APP_DATA");
            return Path.Combine(Path.GetFullPath(local),"CollabTownCommunity");
        }
    }
    internal static string Portable {get{return Path.Combine(Root,"Runtime","node-"+Version+"-x64","node.exe");}}
    internal static bool Absolute(string path){
        return !String.IsNullOrEmpty(path)&&Regex.IsMatch(path,@"^[A-Za-z]:[\\/]");
    }
    internal static string Hash(Stream input){
        using(SHA256 sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
    }
    internal static bool Pinned(string file){
        if(!File.Exists(file)||new FileInfo(file).Length!=Bytes||(File.GetAttributes(file)&FileAttributes.ReparsePoint)!=0)return false;
        using(var s=File.OpenRead(file))return Hash(s)==Pin;
    }
    private static bool Compatible(string file){
        try {
            if(!Absolute(file)||!File.Exists(file)||FileVersionInfo.GetVersionInfo(file).FileMajorPart<24)return false;
            using(var reader=new BinaryReader(File.OpenRead(file))){
                if(reader.ReadUInt16()!=0x5a4d)return false;
                reader.BaseStream.Position=60;
                reader.BaseStream.Position=reader.ReadUInt32();
                return reader.ReadUInt32()==0x4550&&reader.ReadUInt16()==0x8664;
            }
        }catch(Exception){return false;}
    }
    internal static string Find(){
        string user=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        // A redirected harness profile must not pick another profile's cache.
        string profile=Environment.GetEnvironmentVariable("USERPROFILE");
        bool useCache=Absolute(user)&&(String.IsNullOrEmpty(profile)||String.Equals(user,profile.TrimEnd('\\'),StringComparison.OrdinalIgnoreCase));
        string pf=Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string pf64=Environment.GetEnvironmentVariable("ProgramW6432")??pf;
        string[] choices={
            Path.Combine(pf64,@"nodejs\node.exe"),
            useCache?Path.Combine(user,@".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"):null
        };
        foreach(string file in choices)if(Compatible(file))return file;
        foreach(string entry in (Environment.GetEnvironmentVariable("Path")??"").Split(';')){
            string dir=entry.Trim().Trim('"');
            if(!Absolute(dir))continue;
            try{
                string n=Path.GetFullPath(Path.Combine(dir,"node.exe"));
                if(Compatible(n))return n;
            }catch(ArgumentException){}
        }
        if(Pinned(Portable)&&Compatible(Portable))return Portable;
        return null;
    }
}
