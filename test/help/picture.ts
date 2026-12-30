import { glPicture } from '../../site/js/draw/screen.ts';

declare global {
  var glPicture: typeof import('../../site/js/draw/screen.ts').glPicture;
}
window.glPicture = glPicture;
