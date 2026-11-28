import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { Button } from '../button/button';
import { ConfirmDialog } from './confirm-dialog';
import { Dialog } from './dialog';

const meta = {
  title: 'Overlay/Dialog',
  component: Dialog,
  args: { open: false, title: 'convite enviado', onClose: fn() },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  render: function BasicStory(args) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>abrir</Button>
        <Dialog
          {...args}
          open={open}
          onClose={() => setOpen(false)}
          actions={
            <Button size="sm" onClick={() => setOpen(false)}>
              ok
            </Button>
          }
        >
          o convite chega quando a pessoa entrar no myrooms.
        </Dialog>
      </>
    );
  },
};

export const ConfirmWithTypedText: Story = {
  render: function ConfirmStory() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button tone="danger" onClick={() => setOpen(true)}>
          excluir sala
        </Button>
        <ConfirmDialog
          open={open}
          title="excluir sala"
          description="as mensagens cifradas desta sala serão apagadas para todos."
          confirmLabel="excluir"
          requireText="geral"
          onCancel={() => setOpen(false)}
          onConfirm={() => setOpen(false)}
        />
      </>
    );
  },
};
