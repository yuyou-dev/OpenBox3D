import {computePaperOptics} from './computePaperOptics.js';

self.onmessage = ({data}) => {
  const result = computePaperOptics(data);
  self.postMessage(result, [result.normalData.buffer, result.coatData.buffer, result.rough.buffer, result.sheen.buffer]);
};
