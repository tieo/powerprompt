// The elements of a scene whose words are on screen: every kind but notes. A scene whose body is only words
// (`#scene[Words]`) has no elements; its words are the scene's own, shown through one element of their own under
// the id `<scene>/w`, which a generated result places like any other word element.
import type { Element, Scene } from '@powerprompt/syntax';

export const ownWordsId = (scene: Pick<Scene, 'id'>) => `${scene.id}/w`;

export function wordElements(scene: Scene): Element[] {
  const shown = scene.elements.filter((e) => e.kind !== 'notes' && e.words != null);
  if (!scene.words) return shown;
  const own: Element = {
    id: ownWordsId(scene),
    label: null,
    kind: 'text',
    parent: null,
    state: null,
    look: null,
    words: scene.words,
    lang: scene.lang,
    range: scene.range,
  };
  return [own, ...shown];
}
