// Rein lesende Prüfung nach Microsofts detect-midi-services-Beispiel.
// Veröffentlichte ABI/IIDs aus microsoft/MIDI, Stand 798dbe381ec12586a2e65e667883d8684ef39bfe.
// Keine SDK-/Preview-DLL, keine Diensteinrichtung und keine Porterzeugung.
using System;
using System.Runtime.InteropServices;

public sealed class WindowsMidiProbeResult
{
    public uint build;
    public bool is64BitOs;
    public bool is64BitProcess;
    public bool supportedWindows;
    public bool apiFactoryAvailable;
    public bool? systemProvided;
    public int? apiMode;
    public bool sessionFactoryAvailable;
    public bool virtualDeviceFactoryAvailable;
    public string apiHResult;
    public string sessionHResult;
    public string virtualDeviceHResult;
    public string error;
}

public static class WindowsMidiServicesReadOnlyProbe
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct OsVersion
    {
        public uint size, major, minor, build, platform;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string servicePack;
    }
    [DllImport("ntdll.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int RtlGetVersion(ref OsVersion version);
    [DllImport("combase.dll", ExactSpelling = true)] static extern int RoInitialize(uint kind);
    [DllImport("combase.dll", ExactSpelling = true)] static extern void RoUninitialize();
    [DllImport("combase.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int WindowsCreateString(string text, uint length, out IntPtr value);
    [DllImport("combase.dll", ExactSpelling = true)] static extern int WindowsDeleteString(IntPtr value);
    [DllImport("combase.dll", ExactSpelling = true)]
    static extern int RoGetActivationFactory(IntPtr name, ref Guid iid, out IntPtr factory);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int GetMode(IntPtr self, out int mode);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int IsSystemProvided(IntPtr self, out byte provided);

    static int Factory(string name, Guid iid, out IntPtr factory)
    {
        factory = IntPtr.Zero;
        IntPtr text = IntPtr.Zero;
        try
        {
            int hr = WindowsCreateString(name, (uint)name.Length, out text);
            return hr < 0 ? hr : RoGetActivationFactory(text, ref iid, out factory);
        }
        finally { if (text != IntPtr.Zero) WindowsDeleteString(text); }
    }
    static string Hex(int hr) { return "0x" + unchecked((uint)hr).ToString("X8"); }
    static string CheckFactory(string name, out bool present)
    {
        IntPtr factory = IntPtr.Zero;
        try
        {
            int hr = Factory(name, new Guid("AF86E2E0-B12D-4C6A-9C5A-D7AA65101E90"), out factory);
            present = hr >= 0 && factory != IntPtr.Zero;
            return Hex(hr);
        }
        finally { if (factory != IntPtr.Zero) Marshal.Release(factory); }
    }
    public static WindowsMidiProbeResult Run()
    {
        var result = new WindowsMidiProbeResult();
        result.is64BitOs = Environment.Is64BitOperatingSystem;
        result.is64BitProcess = Environment.Is64BitProcess;
        IntPtr api = IntPtr.Zero, provenance = IntPtr.Zero;
        bool initialized = false;
        try
        {
            var version = new OsVersion();
            version.size = (uint)Marshal.SizeOf(typeof(OsVersion));
            if (RtlGetVersion(ref version) != 0) { result.error = "os_version_query_failed"; return result; }
            result.build = version.build;
            result.supportedWindows = version.major >= 10 && version.build >= 26200 && result.is64BitOs && result.is64BitProcess;
            // Microsoft schließt 24H2 (26100) für diese API ausdrücklich aus.
            if (!result.supportedWindows) return result;
            int init = RoInitialize(1); // Eigener MTA-Prozess, keine fremde UI-Apartmentannahme.
            if (init < 0) { result.error = "winrt_initialization_failed"; return result; }
            initialized = true;
            int hr = Factory("Windows.Devices.Midi2.MidiApi", new Guid("8087b303-0519-C0DE-31D1-EE0010000000"), out api);
            result.apiHResult = Hex(hr);
            result.apiFactoryAvailable = hr >= 0 && api != IntPtr.Zero;
            if (!result.apiFactoryAvailable) return result;
            var iid2 = new Guid("8087b303-0519-C0DE-31D1-EE0010000002");
            if (Marshal.QueryInterface(api, ref iid2, out provenance) >= 0 && provenance != IntPtr.Zero)
            {
                var method = (IsSystemProvided)Marshal.GetDelegateForFunctionPointer(
                    Marshal.ReadIntPtr(Marshal.ReadIntPtr(provenance), 6 * IntPtr.Size), typeof(IsSystemProvided));
                byte supplied;
                if (method(provenance, out supplied) >= 0) result.systemProvided = supplied != 0;
            }
            // Ohne bestätigte Systemkopie werden keine weiteren API-Methoden aufgerufen.
            if (result.systemProvided != true) return result;
            var getMode = (GetMode)Marshal.GetDelegateForFunctionPointer(
                Marshal.ReadIntPtr(Marshal.ReadIntPtr(api), 7 * IntPtr.Size), typeof(GetMode));
            int mode;
            if (getMode(api, out mode) >= 0) result.apiMode = mode;
            // Slot 6 wäre EnsureServiceAvailable. Dieser wird bewusst NICHT aufgerufen,
            // weil er den Dienst bedarfsgesteuert starten kann.
            result.sessionHResult = CheckFactory("Windows.Devices.Midi2.MidiSession", out result.sessionFactoryAvailable);
            result.virtualDeviceHResult = CheckFactory("Windows.Devices.Midi2.Transports.Virtual.MidiVirtualDeviceManager", out result.virtualDeviceFactoryAvailable);
        }
        catch { result.error = "native_query_failed"; }
        finally
        {
            if (provenance != IntPtr.Zero) Marshal.Release(provenance);
            if (api != IntPtr.Zero) Marshal.Release(api);
            if (initialized) RoUninitialize();
        }
        return result;
    }
}
