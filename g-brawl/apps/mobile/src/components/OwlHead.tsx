// src/components/OwlHead.tsx — tête de hibou (même dessin que la boule des onglets)
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

export default function OwlHead({ size = 44 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d="M10 34 L18 6 L40 22 Q50 19 60 22 L82 6 L90 34 Q96 50 89 66 Q80 90 50 92 Q20 90 11 66 Q4 50 10 34 Z" fill="#222" />
      <Ellipse cx="50" cy="56" rx="38" ry="29" fill="#fff" />
      <Circle cx="34" cy="54" r="13" fill="#1a1a1a" />
      <Circle cx="66" cy="58" r="13" fill="#1a1a1a" />
      <Circle cx="38" cy="49" r="4.5" fill="#fff" />
      <Circle cx="70" cy="53" r="4.5" fill="#fff" />
      <Path d="M43 64 Q50 60 57 64 L53 76 Q50 79 47 76 Z" fill="#808080" />
      <Path d="M46 69 Q50 67 54 69 L52 75 Q50 77 48 75 Z" fill="#555" />
    </Svg>
  );
}