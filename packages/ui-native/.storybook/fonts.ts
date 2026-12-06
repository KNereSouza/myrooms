import regular from '@fontsource/space-mono/files/space-mono-latin-400-normal.woff2?url';
import bold from '@fontsource/space-mono/files/space-mono-latin-700-normal.woff2?url';

/** O ui-native pede as famílias do expo-font; aqui elas apontam para os arquivos da Space Mono. */
const style = document.createElement('style');
style.textContent = `
@font-face { font-family: "SpaceMono_400Regular"; src: url("${regular}") format("woff2"); }
@font-face { font-family: "SpaceMono_700Bold"; src: url("${bold}") format("woff2"); }
body { margin: 0; }
`;
document.head.append(style);
