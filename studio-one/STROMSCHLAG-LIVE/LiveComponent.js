include_file(
  "resource://com.presonus.musicdevices/sdk/controlsurfacecomponent.js",
);
class StromschlagLiveComponent extends PreSonus.ControlSurfaceComponent {}
function createStromschlagLiveComponent() {
  return new StromschlagLiveComponent();
}
