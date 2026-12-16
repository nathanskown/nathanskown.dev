// Keep the home screen's simulation off the input/rendering thread.
importScripts("parks.js" + location.search, "sim.js" + location.search);
self.onmessage = ({ data: key }) => {
  self.postMessage(self.DingersSim.diffTag(self.DingersSim.dayOdds(key), key));
};
