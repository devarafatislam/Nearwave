import { Platform, type ViewStyle } from 'react-native';

/**
 * For a background layer (gradient, blur) laid absolutely under a component's content.
 * Phones draw children in order, so the content is already on top. In a browser an absolutely
 * positioned layer paints over in-flow siblings such as SVG icons, so there it moves behind them.
 * react-native-web views each form their own stacking context, so the layer stays above the
 * parent's own background.
 */
export const behindContent: ViewStyle | null = Platform.OS === 'web' ? { zIndex: -1 } : null;
