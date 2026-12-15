// A fixed frame is in output pixels. Its CSS preview may be much smaller.
export const PHOTO_FRAMES={
  '9:16':[1080,1920], '2:3':[1280,1920], '4:5':[1536,1920], '1:1':[1920,1920],
  '5:4':[1920,1536], '3:2':[1920,1280], '16:9':[1920,1080]
};

export function viewportSize({props,el}) {
  return props?.photoFrame ?? [el.clientWidth||10,el.clientHeight||10];
}
