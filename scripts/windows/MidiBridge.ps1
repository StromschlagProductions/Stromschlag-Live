param([switch]$List,[string]$InputName,[string]$OutputName)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding=[System.Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Threading;
public class LiveMidiBridge : IDisposable {
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct Caps {public ushort mid,pid;public uint version;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string name;public ushort technology,voices,notes,channelMask;public uint support;}
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct InCaps {public ushort mid,pid;public uint version;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string name;public uint support;}
 [StructLayout(LayoutKind.Sequential)] public struct Header {public IntPtr data;public uint length,recorded;public IntPtr user;public uint flags;public IntPtr next,reserved;public uint offset;[MarshalAs(UnmanagedType.ByValArray,SizeConst=8)]public IntPtr[] reservedArray;}
 public delegate void Callback(IntPtr handle,uint message,IntPtr instance,IntPtr p1,IntPtr p2);
 [DllImport("winmm.dll")]static extern uint midiInGetNumDevs();[DllImport("winmm.dll")]static extern uint midiOutGetNumDevs();
 [DllImport("winmm.dll",CharSet=CharSet.Unicode)]static extern uint midiInGetDevCapsW(UIntPtr id,out InCaps caps,uint size);
 [DllImport("winmm.dll",CharSet=CharSet.Unicode)]static extern uint midiOutGetDevCapsW(UIntPtr id,out Caps caps,uint size);
 [DllImport("winmm.dll")]static extern uint midiInOpen(out IntPtr h,uint id,Callback cb,IntPtr instance,uint flags);
 [DllImport("winmm.dll")]static extern uint midiOutOpen(out IntPtr h,uint id,IntPtr cb,IntPtr instance,uint flags);
 [DllImport("winmm.dll")]static extern uint midiInPrepareHeader(IntPtr h,IntPtr p,uint size);
 [DllImport("winmm.dll")]static extern uint midiInUnprepareHeader(IntPtr h,IntPtr p,uint size);
 [DllImport("winmm.dll")]static extern uint midiInAddBuffer(IntPtr h,IntPtr p,uint size);
 [DllImport("winmm.dll")]static extern uint midiInStart(IntPtr h);
 [DllImport("winmm.dll")]static extern uint midiInReset(IntPtr h);
 [DllImport("winmm.dll")]static extern uint midiInClose(IntPtr h);
 [DllImport("winmm.dll")]static extern uint midiOutPrepareHeader(IntPtr h,IntPtr p,uint size);
 [DllImport("winmm.dll")]static extern uint midiOutUnprepareHeader(IntPtr h,IntPtr p,uint size);
 [DllImport("winmm.dll")]static extern uint midiOutLongMsg(IntPtr h,IntPtr p,uint size);
 [DllImport("winmm.dll")]static extern uint midiOutReset(IntPtr h);
 [DllImport("winmm.dll")]static extern uint midiOutClose(IntPtr h);
 IntPtr input,output;Callback callback;bool closing;IntPtr[] headers=new IntPtr[4],buffers=new IntPtr[4];readonly object gate=new object();uint size=(uint)Marshal.SizeOf(typeof(Header));
 static void Check(uint code){if(code!=0)throw new Exception("WinMM Fehler "+code);}
 public static string[] Names(bool incoming){uint count=incoming?midiInGetNumDevs():midiOutGetNumDevs();string[] names=new string[count];for(uint i=0;i<count;i++){if(incoming){InCaps c;Check(midiInGetDevCapsW((UIntPtr)i,out c,(uint)Marshal.SizeOf(typeof(InCaps))));names[i]=c.name;}else{Caps c;Check(midiOutGetDevCapsW((UIntPtr)i,out c,(uint)Marshal.SizeOf(typeof(Caps))));names[i]=c.name;}}return names;}
 static uint Find(string name,bool incoming){string[] names=Names(incoming);int found=-1;for(int i=0;i<names.Length;i++)if(names[i]==name){if(found!=-1)throw new Exception("Portname mehrdeutig");found=i;}if(found<0)throw new Exception("Port fehlt");return(uint)found;}
 public LiveMidiBridge(string incoming,string outgoing){try{callback=Receive;Check(midiOutOpen(out output,Find(outgoing,false),IntPtr.Zero,IntPtr.Zero,0));Check(midiInOpen(out input,Find(incoming,true),callback,IntPtr.Zero,0x30000));for(int i=0;i<4;i++){buffers[i]=Marshal.AllocHGlobal(32768);headers[i]=Marshal.AllocHGlobal((int)size);Header h=new Header{data=buffers[i],length=32768,reservedArray=new IntPtr[8]};Marshal.StructureToPtr(h,headers[i],false);Check(midiInPrepareHeader(input,headers[i],size));Check(midiInAddBuffer(input,headers[i],size));}Check(midiInStart(input));}catch{Dispose();throw;}}
 void Receive(IntPtr handle,uint message,IntPtr instance,IntPtr p1,IntPtr p2){if(message!=0x3C4&&message!=0x3C6)return;lock(gate){if(closing)return;Header h=(Header)Marshal.PtrToStructure(p1,typeof(Header));if(message==0x3C4&&h.recorded>0){byte[] data=new byte[h.recorded];Marshal.Copy(h.data,data,0,data.Length);Console.WriteLine("{\"type\":\"midi\",\"data\":\""+Convert.ToBase64String(data)+"\"}");}else if(message==0x3C6)Console.WriteLine("{\"type\":\"error\"}");midiInAddBuffer(input,p1,size);}}
 public void Send(byte[] bytes){if(bytes.Length>32768)throw new Exception("MIDI-Rahmen zu gross");IntPtr buffer=Marshal.AllocHGlobal(bytes.Length),ptr=Marshal.AllocHGlobal((int)size);bool prepared=false;try{Marshal.Copy(bytes,0,buffer,bytes.Length);Header h=new Header{data=buffer,length=(uint)bytes.Length,reservedArray=new IntPtr[8]};Marshal.StructureToPtr(h,ptr,false);Check(midiOutPrepareHeader(output,ptr,size));prepared=true;Check(midiOutLongMsg(output,ptr,size));int wait=0;while((((Header)Marshal.PtrToStructure(ptr,typeof(Header))).flags&1)==0){if(wait++>500){midiOutReset(output);throw new Exception("MIDI-Ausgabe blockiert");}Thread.Sleep(1);}}finally{if(prepared)midiOutUnprepareHeader(output,ptr,size);Marshal.FreeHGlobal(ptr);Marshal.FreeHGlobal(buffer);}}
 public void Dispose(){lock(gate){closing=true;}if(input!=IntPtr.Zero){midiInReset(input);for(int i=0;i<4;i++)if(headers[i]!=IntPtr.Zero){midiInUnprepareHeader(input,headers[i],size);Marshal.FreeHGlobal(headers[i]);Marshal.FreeHGlobal(buffers[i]);}midiInClose(input);input=IntPtr.Zero;}if(output!=IntPtr.Zero){midiOutReset(output);midiOutClose(output);output=IntPtr.Zero;}}
}
'@
if($List){@{inputs=@([LiveMidiBridge]::Names($true));outputs=@([LiveMidiBridge]::Names($false))}|ConvertTo-Json -Compress;exit}
$bridge=$null
try{$bridge=[LiveMidiBridge]::new($InputName,$OutputName);while($null -ne ($line=[Console]::ReadLine())){$bridge.Send([Convert]::FromBase64String($line))}}catch{[Console]::WriteLine('{"type":"error"}');exit 1}finally{if($null -ne $bridge){$bridge.Dispose()}}
