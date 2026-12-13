import type { Meta, StoryObj } from '@storybook/react-vite';
import { View } from 'react-native';
import { fn } from 'storybook/test';
import { Button } from '../button/button';
import { Heading } from '../heading/heading';
import { Input } from '../input/input';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Wordmark } from '../wordmark/wordmark';
import { MonoText } from './mono-text';
import { spacing } from './theme';

const meta = {
  title: 'Componentes',
  decorators: [
    (Story) => (
      <View style={{ flex: 1, padding: spacing[6], gap: spacing[6], justifyContent: 'center' }}>
        <Story />
      </View>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Botoes: Story = {
  render: () => (
    <>
      <Button label="entrar" onPress={fn()} />
      <Button label="sem colchetes" brackets={false} onPress={fn()} />
      <Button label="sair" variant="link" onPress={fn()} />
      <Button label="remover" variant="link" tone="danger" onPress={fn()} />
      <Button label="desabilitado" disabled onPress={fn()} />
    </>
  ),
};

export const Campos: Story = {
  render: () => (
    <>
      <Input label="e-mail" placeholder="pessoa@exemplo.com" />
      <Input
        label="frase-senha"
        hint="mínimo de 12 caracteres"
        secureTextEntry
        revealable
        defaultValue="bolha-babosa-pomba-sobra-deslize-habitar"
      />
      <Input label="e-mail" defaultValue="ana@" error="e-mail inválido" />
    </>
  ),
};

export const Tipografia: Story = {
  render: () => (
    <>
      <Heading level={1}>título</Heading>
      <Heading level={2}>subtítulo</Heading>
      <Heading level={3}>seção</Heading>
      <MonoText>texto base</MonoText>
      <MonoText tone="muted" size="sm">
        texto apagado
      </MonoText>
      <MonoText bold>texto em negrito</MonoText>
    </>
  ),
};

export const LinhasDeTerminal: Story = {
  render: () => (
    <>
      <TerminalLine>linha padrão</TerminalLine>
      <TerminalLine tone="fg">linha em destaque</TerminalLine>
      <TerminalLine tone="ok">chaves desbloqueadas</TerminalLine>
      <TerminalLine tone="danger">falha ao entrar</TerminalLine>
      <TerminalLine prefix="$">comando</TerminalLine>
    </>
  ),
};

export const Carregando: Story = {
  render: () => <Loading label="conectando" />,
};

export const Marca: Story = {
  render: () => (
    <>
      <Wordmark mode="static" size="sm" />
      <Wordmark mode="static" size="md" />
      <Wordmark mode="loop" size="lg" />
    </>
  ),
};
