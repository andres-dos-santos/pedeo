import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { BottomModal } from '@/components/ui/bottom-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';
import {
  formatPostalCode,
  isCompletePostalCode,
  readPostalCode,
  savePostalCode,
} from '@/models/postal-code';

type Props = { accountKey: string; userId?: string };

export function FirstOrderPostalCode({ accountKey, userId }: Props) {
  const colors = useTheme();
  const client = useQueryClient();
  const queryKey = ['first-order-postal-code', accountKey];
  const { data: saved, isPending } = useQuery({
    queryKey,
    queryFn: () => (userId ? readPostalCode(userId) : null),
    staleTime: Infinity,
  });
  const [inlineCode, setInlineCode] = useState('');
  const [draft, setDraft] = useState('');
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const textColor = { color: colors.text };
  const fieldStyle = [
    styles.field,
    textColor,
    { backgroundColor: colors.background, borderColor: colors.border },
  ];
  const actionLabel = saved ? 'Alterar CEP' : 'Conferir CEP';

  function open() {
    Keyboard.dismiss();
    setError('');
    setDraft(saved || inlineCode);
    setStep(!saved && isCompletePostalCode(inlineCode) ? 'confirm' : 'edit');
  }

  function review() {
    if (!isCompletePostalCode(draft)) {
      setError('Digite os 8 números do CEP.');
      return;
    }
    Keyboard.dismiss();
    setError('');
    setStep('confirm');
  }

  async function confirm(dismiss: () => void) {
    if (step !== 'confirm' || !isCompletePostalCode(draft) || saving) return;
    setSaving(true);
    setError('');
    try {
      if (userId && draft !== saved) await savePostalCode(userId, draft);
      client.setQueryData(queryKey, draft);
      setInlineCode('');
      dismiss();
    } catch {
      setError('Não foi possível salvar o CEP. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomModal.Root>
      <View
        style={[styles.card, { backgroundColor: colors.backgroundElement }]}
      >
        <BottomModal.Trigger
          accessibilityLabel={actionLabel}
          disabled={isPending || saving}
          onPress={open}
          style={StyleSheet.absoluteFill}
        />
        <Text pointerEvents="none" style={[styles.title, textColor]}>
          {saved ? 'CEP do pedido' : 'Primeiro pedido'}
        </Text>
        {saved ? (
          <Text pointerEvents="none" style={[styles.code, textColor]}>
            {saved}
          </Text>
        ) : (
          <Input.Root label="CEP" pointerEvents="box-none">
            <Input.Label pointerEvents="none" style={textColor} />
            <Input.Field
              editable={!isPending}
              value={inlineCode}
              onChangeText={(value) => setInlineCode(formatPostalCode(value))}
              keyboardType="number-pad"
              autoComplete="postal-code"
              placeholder="00000-000"
              returnKeyType="done"
              style={fieldStyle}
            />
          </Input.Root>
        )}
        <View pointerEvents="none" style={[styles.action, { backgroundColor: colors.brand }]}>
          <Button.Label>{actionLabel}</Button.Label>
        </View>
      </View>

      <BottomModal.Content>
        {(dismiss) => (
          <>
            <BottomModal.Title>
              {step === 'confirm' ? 'É esse mesmo o CEP?' : 'Qual é o seu CEP?'}
            </BottomModal.Title>
            {step === 'confirm' ? (
              <Text style={[styles.code, textColor]}>{draft}</Text>
            ) : (
              <BottomModal.Field
                accessibilityLabel="CEP do pedido"
                autoComplete="postal-code"
                keyboardType="number-pad"
                returnKeyType="done"
                value={draft}
                placeholder="00000-000"
                placeholderTextColor={colors.textPlaceholder}
                selectionColor={colors.brand}
                underlineColorAndroid={colors.transparent}
                onChangeText={(value) => {
                  setDraft(formatPostalCode(value));
                  setError('');
                }}
                onSubmitEditing={review}
                style={fieldStyle}
              />
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: colors.error }}>
                {error}
              </Text>
            )}
            {step === 'confirm' ? (
              <>
                <Button.Root disabled={saving} onPress={() => confirm(dismiss)}>
                  <Button.Label>
                    {saving ? 'Salvando…' : 'Confirmar CEP'}
                  </Button.Label>
                </Button.Root>
                <Button.Root
                  variant="outline"
                  disabled={saving}
                  onPress={() => {
                    setError('');
                    setStep('edit');
                  }}
                >
                  <Button.Label>Editar CEP</Button.Label>
                </Button.Root>
              </>
            ) : (
              <Button.Root onPress={review}>
                <Button.Label>Conferir CEP</Button.Label>
              </Button.Root>
            )}
          </>
        )}
      </BottomModal.Content>
    </BottomModal.Root>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 20, gap: 16 },
  title: { fontFamily: font.title[700], fontSize: 22 },
  field: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontFamily: font.sans[400],
    fontSize: 18,
  },
  code: {
    fontFamily: font.sans[600],
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
  action: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9999,
  },
});
