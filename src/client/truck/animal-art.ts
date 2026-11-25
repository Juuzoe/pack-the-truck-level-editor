import type { Painter } from './painter';

/** Coordinates are traced in each reference animal's own design space.
 * These transforms place the design over its existing cargo body.
 */
export const ELEPHANT_NOSTRIL = { x: 106.2, y: 17.8 } as const;

type Pose = {
  kind: string;
  activity: string | undefined;
  t: number;
  progress: number;
  gait: number;
  hidden: number;
  eye: (x: number, y: number) => void;
};

/** Approved five-animal cutouts. The caller supplies body, fear, outfit and dance transforms. */
export function drawApprovedAnimal(P: Painter, pose: Pose): boolean {
  const { kind, activity, t, progress, gait, hidden, eye } = pose;
  if (!['elephant', 'sheep', 'sloth', 'crocodile', 'tortoise'].includes(kind)) return false;
  const ink = '#493527', cream = '#fae8c9';
  const cut = (points: [number, number][], color: string, edge: string | null = ink, width = 4) =>
    P.poly(points.map(([x, y]) => ({ x, y })), color, edge, width);
  const line = (points: [number, number][], color = ink, width = 2) =>
    P.polyline(points.map(([x, y]) => ({ x, y })), width, color);
  const stride = gait * 1.7;
  P.save();
  if (kind === 'elephant') {
    P.translate(-65, -45);
    P.scale(0.8, 0.73);
    const blue = '#9ca3b0', shade = '#838d9d';
    // Tail and all four closed feet are behind the body; no unfinished limb roots.
    cut([[20, 62], [12, 78], [7, 100], [1, 110], [5, 116], [12, 105], [16, 82], [26, 68]], shade);
    cut([[60, 85], [76, 88], [79 + stride, 143], [61 + stride, 143], [56, 118]], shade);
    cut([[123, 85], [138, 83], [146 - stride, 143], [127 - stride, 143]], shade);
    // A real curled trunk, drawn behind the head so its root has no cross seam.
    const sniff = activity === 'inhale' ? Math.sin(t * 22) * 1.1 : 0;
    cut([[171, 49], [183, 60], [187, 83], [194, 100], [201, 103],
      [209, 97], [211 + sniff, 85], [218 + sniff, 83], [223, 89], [221, 104],
      [211, 117], [196, 122], [183, 119], [174, 110], [167, 93], [161, 69]], blue);
    cut([[18, 61], [35, 39], [70, 29], [88, 10], [112, 0], [138, 10], [143, 20],
      [158, 18], [175, 30], [183, 48], [182, 63], [173, 75], [157, 70], [149, 81],
      [147, 108], [154 + stride, 145], [117 + stride, 145], [111, 108], [101, 98],
      [75, 98], [66, 118], [65 - stride, 145], [24 - stride, 145], [32, 111], [24, 92], [17, 81]], blue);
    cut([[24, 89], [39, 87], [52, 79], [51, 104], [38, 117], [31, 137], [25, 142], [32, 111]], shade, null);
    cut([[54, 81], [71, 87], [92, 86], [110, 89], [105, 96], [76, 96], [63, 94]], '#dacbb8', null);
    // The dominant ear is a broad hanging plane, not the old tiny inset ring.
    P.save();
    P.translate(108, 44);
    P.rotate(activity === 'inhale' ? Math.sin(t * 13) * 0.025 : 0);
    P.translate(-108, -44);
    cut([[91, 12], [113, 9], [140, 19], [146, 41], [139, 69], [124, 91], [100, 103], [80, 83], [69, 51], [75, 29]], '#a5acb7');
    cut([[92, 26], [116, 25], [133, 32], [131, 58], [120, 81], [103, 91], [88, 74], [80, 48]], '#ddcbbd', null);
    P.restore();
    cut([[154, 72], [165, 75], [174, 73], [171, 82], [163, 86], [150, 81]], cream);
    if (activity === 'inhale' || activity === 'sneeze') {
      line([[153, 48], [159, 51], [164, 48]], ink, 2.5);
      if (activity === 'inhale') P.ellipse(158, 65, 6 + progress * 4, 5 + progress * 3, '#b5bbc3');
    } else eye(157, 48);
    line([[175, 59], [179, 62]], shade, 2);
    line([[180, 69], [183, 72]], shade, 2);
    line([[211, 86], [216, 88]], ink, 2);
    for (const [x, y] of [[31 - stride, 142], [47 - stride, 142], [124 + stride, 142], [140 + stride, 142], [68 + stride, 140], [134 - stride, 140]] as const)
      P.ellipse(x, y, 3.2, 4, cream);
  } else if (kind === 'sheep') {
    P.translate(-55, -42);
    P.scale(0.65);
    const fleece = '#fae9c9', woolShade = '#e9d4a8', hoof = '#77604e';
    cut([[63, 95], [77, 94], [81 + stride, 136], [65 + stride, 136]], '#90765c');
    cut([[129, 93], [142, 93], [148 - stride, 136], [133 - stride, 136]], '#90765c');
    cut([[38, 93], [59, 95], [60 - stride, 140], [39 - stride, 140]], hoof);
    cut([[109, 96], [130, 94], [135 + stride, 140], [113 + stride, 140]], hoof);
    // Broad irregular fleece lobes and a low, rounded belly match the chosen sheet.
    cut([[4, 57], [13, 39], [32, 32], [40, 17], [60, 20], [74, 8], [94, 12],
      [106, 1], [125, 3], [139, 18], [154, 21], [161, 37], [157, 57], [161, 75],
      [149, 90], [146, 108], [128, 110], [116, 123], [99, 115], [81, 125],
      [67, 114], [48, 122], [37, 109], [20, 109], [14, 96], [2, 85], [6, 72]], fleece);
    cut([[8, 79], [25, 91], [45, 91], [59, 99], [79, 95], [98, 104], [116, 98],
      [132, 103], [149, 90], [146, 108], [128, 110], [116, 123], [99, 115],
      [81, 125], [67, 114], [48, 122], [37, 109], [20, 109], [14, 96], [2, 85]], woolShade, null);
    cut([[139, 31], [160, 25], [178, 35], [187, 49], [185, 64], [171, 77], [151, 75], [137, 61]], '#8c715a');
    cut([[135, 27], [122, 26], [118, 40], [127, 50], [141, 37]], '#a38668');
    cut([[163, 27], [176, 27], [182, 36], [174, 40]], '#9a7c60', null);
    eye(166, 46);
    cut([[182, 53], [188, 55], [184, 59]], ink, null);
    if (activity === 'compress' || activity === 'rebound') P.ellipse(178, 68, 4, 5, '#574333');
    else line([[176, 67], [181, 65]], ink, 1.8);
    cut([[69, 38], [64, 54], [72, 64], [67, 48]], '#e2c99b', null);
  } else if (kind === 'sloth') {
    P.translate(-41, -38);
    P.scale(0.56);
    const fur = '#b2997d', shade = '#8f795f', face = '#f2dbb5';
    // Four-limbed, forward-reaching stance; the old compact bean body is gone.
    cut([[46, 82], [64, 84], [77 + stride, 123], [59 + stride, 127], [43, 111]], shade);
    cut([[116, 65], [139, 73], [164 - stride, 98], [190 - stride, 121], [178 - stride, 128], [148, 112], [126, 99]], '#a68b6d');
    cut([[18, 79], [24, 52], [45, 26], [71, 16], [93, 17], [114, 9],
      [132, 15], [142, 37], [137, 58], [122, 77], [108, 96], [96, 122],
      [78, 124], [73, 106], [53, 99], [43 - stride, 127], [20 - stride, 127], [25, 104]], fur);
    cut([[26, 73], [42, 50], [62, 43], [69, 65], [60, 86], [70, 101], [49, 96], [36, 112], [23, 111]], shade, null);
    // Large cream face and broad diagonal masks preserve the original character.
    cut([[112, 15], [128, 5], [148, 7], [155, 3], [176, 12], [184, 29],
      [179, 47], [163, 57], [140, 56], [120, 45], [111, 30]], fur);
    cut([[126, 18], [143, 13], [160, 16], [171, 13], [178, 28],
      [171, 44], [153, 49], [134, 45], [121, 34]], face, null);
    cut([[125, 26], [139, 20], [150, 25], [143, 35], [128, 38]], '#80694f', null);
    cut([[157, 24], [168, 21], [178, 28], [171, 38], [158, 35]], '#80694f', null);
    eye(140, 27); eye(166, 28);
    cut([[149, 38], [158, 38], [161, 42], [156, 46], [150, 44]], ink, null);
    line([[150, 49], [157, 49]], ink, 1.8);
    const raised = activity === 'grumpy' || activity === 'throw' || activity === 'climb';
    const handX = raised ? (activity === 'grumpy' ? 139 : 166 - Math.max(0, progress - 0.35) * 130) : 146 + stride;
    const handY = raised ? (activity === 'grumpy' ? 13 + Math.sin(t * 12) * 5 : 1 - Math.sin(progress * Math.PI) * 37) : 128;
    const elbowX = raised ? 104 : 112, elbowY = raised ? 38 : 100;
    cut([[91, 54], [106, 57], [elbowX + 10, elbowY - 3], [handX + 10, handY - 7],
      [handX + 15, handY + 5], [handX - 5, handY + 10], [elbowX - 9, elbowY + 12], [83, 73]], fur);
    const claws = (x: number, y: number, lift: boolean) => {
      for (const dx of [-6, 1, 8])
        cut(lift ? [[x + dx, y + 2], [x + dx - 2, y - 9], [x + dx + 3, y - 14], [x + dx + 6, y - 2]] :
          [[x + dx, y - 5], [x + dx + 5, y - 1], [x + dx + 6, y + 10], [x + dx, y + 6]], face, ink, 1.5);
    };
    claws(29 - stride, 125, false);
    claws(181 - stride, 123, false);
    claws(handX, handY + 3, raised);
  } else if (kind === 'crocodile') {
    P.translate(-97, -23);
    P.scale(0.62);
    const green = '#97a560', shadow = '#798647', belly = '#d3d5a0';
    for (const [x, g] of [[126, stride], [226, -stride]] as const)
      cut([[x, 59], [x + 22, 59], [x + 33 + g, 87], [x + 8 + g, 88]], shadow);
    // The dorsal contour continues through the brow and upper snout, avoiding detached jaw bars.
    cut([[0, 58], [49, 41], [65, 23], [87, 25], [100, 8], [117, 23],
      [137, 8], [153, 23], [173, 8], [190, 24], [210, 12], [225, 25],
      [241, 18], [249, 3], [261, 5], [266, 15], [290, 13], [300, 20],
      [299, 30], [247, 35], [236, 69], [211, 71], [219 + stride, 93],
      [188 + stride, 93], [179, 71], [122, 71], [125 - stride, 94],
      [95 - stride, 94], [88, 73], [42, 68]], green);
    cut([[12, 59], [88, 64], [127, 61], [181, 61], [232, 57], [241, 67],
      [211, 71], [179, 71], [122, 71], [88, 73], [42, 68]], belly, null);
    const jawY = activity === 'clamp' ? 53 : 73;
    cut([[232, 42], [247, 42], [297, jawY - 9], [299, jawY - 3], [290, jawY + 3], [243, jawY + 3], [230, 63]], green);
    cut([[247, 56], [293, jawY - 5], [290, jawY], [246, jawY]], belly, null);
    // Three teeth are enough to read at actual game size.
    for (const x of [254, 271, 287])
      cut([[x - 4, 31], [x + 4, 31], [x, activity === 'clamp' ? 36 : 42]], cream, ink, 1.4);
    eye(252, 14);
    P.circle(291, 22, 2.1, ink);
    for (const x of [101 - stride, 194 + stride]) {
      line([[x, 85], [x + 2, 92]], shadow, 1.6);
      line([[x + 9, 86], [x + 11, 92]], shadow, 1.6);
    }
  } else if (kind === 'tortoise') {
    P.translate(-42, -32);
    P.scale(0.55);
    const shell = '#858b4d', scute = '#a3a765', skin = '#b8be78';
    // Neck, head and feet retract behind a complete shell rather than shrinking the shell drawing.
    if (hidden < 0.98) {
      P.save();
      P.translate(48 * hidden, 0);
      P.scale(1 - hidden * 0.8, 1);
      cut([[50, 83], [70, 84], [78 + stride, 120], [54 + stride, 120]], '#8e995b');
      cut([[137, 84], [151, 83], [173 - stride, 119], [151 - stride, 122]], '#8e995b');
      cut([[22, 79], [48, 82], [45 - stride, 129], [14 - stride, 129]], skin);
      cut([[122, 80], [144, 72], [140, 77], [145, 59], [160, 53], [175, 57],
        [182, 68], [181, 90], [173, 97], [163, 95], [150, 100], [148, 93],
        [159 + stride, 129], [127 + stride, 129]], skin);
      eye(167, 71);
      line([[173, 90], [181, 90]], ink, 2);
      for (const x of [21 - stride, 133 + stride])
        for (const dx of [0, 9]) P.ellipse(x + dx, 126, 3.3, 5, cream);
      P.restore();
    }
    cut([[0, 83], [7, 49], [25, 23], [53, 7], [84, 0], [112, 10],
      [138, 33], [151, 62], [153, 92], [127, 105], [32, 105], [10, 99]], shell);
    cut([[28, 27], [54, 11], [78, 7], [79, 31], [60, 45], [34, 40]], scute, null);
    cut([[87, 8], [109, 16], [132, 36], [116, 48], [87, 32]], scute, null);
    cut([[14, 52], [31, 46], [55, 51], [55, 77], [32, 93], [7, 83]], scute, null);
    cut([[64, 52], [85, 39], [110, 53], [111, 80], [89, 98], [61, 83]], scute, null);
    cut([[121, 53], [139, 43], [148, 65], [148, 85], [122, 97], [117, 81]], scute, null);
    line([[14, 99], [43, 104], [123, 104], [149, 93]], '#606637', 3);
    if (hidden > 0.8) {
      line([[126, 90], [132, 85]], ink, 2.5);
      line([[138, 85], [144, 91]], ink, 2.5);
    }
  }
  P.restore();
  return true;
}
