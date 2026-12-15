export function browserDownload(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
let sink = browserDownload;
export function setOutputSink(handler) { sink = handler || browserDownload; }
export const getOutputSink = () => sink;
export const downloadFile = (blob, name) => sink(blob, name);
