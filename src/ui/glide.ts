import { Easing, LinearTransition } from 'react-native-reanimated';

/** Something just done glides to its new place in a list, and the others slide over to make room. */
export const GLIDE = LinearTransition.duration(460).easing(Easing.inOut(Easing.cubic));
