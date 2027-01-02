import { useMutation, useQuery } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomModal } from '@/components/ui/bottom-modal';
import { Button } from '@/components/ui/button';
import { InlineButton } from '@/components/ui/inline-button';
import { SimpleItem } from '@/components/ui/simple-item';
import { Text } from '@/components/ui/text';
import { font } from '@/constants/font';
import { useTheme } from '@/hooks/use-theme';
import { type AddressDetails, lookupPostalCode } from '@/models/postal-code';

type Props = {
  postalCode: string;
  streetNumber?: string;
  suggestion?: AddressDetails;
  canConfirm?: boolean;
  onConfirm?: (address: AddressDetails) => Promise<void>;
  onDismiss: (confirmed?: AddressDetails) => void;
};

export function CheckoutPostalCodeModal({
  postalCode,
  streetNumber,
  suggestion,
  canConfirm = true,
  onConfirm,
  onDismiss,
}: Props) {
  const confirmed = useRef<AddressDetails | undefined>(undefined);
  const [draftStreet, setDraftStreet] = useState('');
  const [draftNeighborhood, setDraftNeighborhood] = useState('');
  const colors = useTheme();
  const lookup = useQuery({
    queryKey: ['postal-code-address', postalCode],
    enabled: !suggestion,
    queryFn: () => lookupPostalCode(postalCode),
    staleTime: 60 * 60 * 1000,
    retry: false,
    networkMode: 'always',
  });
  const address = suggestion ?? lookup.data;
  const loading = !suggestion && lookup.isPending;
  const street = address?.street || draftStreet.trim();
  const neighborhood = address?.neighborhood || draftNeighborhood.trim();
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!address || !street || !neighborhood)
        throw new Error('Confira o endereço.');
      const details = {
        street,
        neighborhood,
        city: address.city,
        state: address.state,
        postalCode,
      };
      await onConfirm?.(details);
      return details;
    },
  });
  const errorColor = { color: colors.error };

  return (
    <BottomModal.Root>
      <BottomModal.Content
        autoPresent
        locked
        showHandle={false}
        onDismiss={() => onDismiss(confirmed.current)}
      >
        {(dismiss) => (
          <>
            <View style={styles.header}>
              <BottomModal.Close
                accessibilityLabel="Fechar confirmação de endereço"
                disabled={save.isPending}
                style={styles.close}
              />
              <BottomModal.Title>Esse é o seu endereço?</BottomModal.Title>
            </View>
            <View
              style={styles.sections}
              accessible={loading}
              accessibilityRole={loading ? 'progressbar' : undefined}
              accessibilityLabel={loading ? 'Consultando CEP' : undefined}
            >
              <SimpleItem.Section>
                <SimpleItem label="CEP" value={postalCode} />
                <SimpleItem
                  label="Rua"
                  value={address?.street}
                  loading={loading}
                />
                <SimpleItem label="Número" value={streetNumber} />
                <SimpleItem
                  label="Bairro"
                  value={address?.neighborhood}
                  loading={loading}
                />
              </SimpleItem.Section>
              {(loading || address) && (
                <SimpleItem.Section>
                  <SimpleItem
                    label="Cidade"
                    value={address?.city}
                    loading={loading}
                  />
                  <SimpleItem
                    label="Estado"
                    value={address?.state}
                    loading={loading}
                  />
                </SimpleItem.Section>
              )}
            </View>
            {!suggestion && lookup.isError ? (
              <>
                <Text
                  accessibilityRole="alert"
                  style={[styles.details, errorColor]}
                >
                  Não foi possível consultar o CEP. Tente novamente.
                </Text>
                <Button.Root variant="outline" onPress={() => lookup.refetch()}>
                  <Button.Label>Tentar novamente</Button.Label>
                </Button.Root>
              </>
            ) : address && !canConfirm ? (
              <Text style={[styles.details, { color: colors.text }]}>
                Entre na sua conta para salvar o endereço.
              </Text>
            ) : address ? (
              <>
                {!address.street && (
                  <MissingAddressField
                    label="Nome da rua"
                    value={draftStreet}
                    onChangeText={setDraftStreet}
                    disabled={save.isPending}
                  />
                )}
                {!address.neighborhood && (
                  <MissingAddressField
                    label="Nome do bairro"
                    value={draftNeighborhood}
                    onChangeText={setDraftNeighborhood}
                    disabled={save.isPending}
                  />
                )}
                {save.isError && (
                  <Text
                    accessibilityRole="alert"
                    style={[styles.details, errorColor]}
                  >
                    {save.error instanceof Error
                      ? save.error.message
                      : 'Não foi possível salvar o endereço. Tente novamente.'}
                  </Text>
                )}
                <Button.Root
                  disabled={save.isPending || !street || !neighborhood}
                  onPress={() =>
                    save.mutate(undefined, {
                      onSuccess: (details) => {
                        confirmed.current = details;
                        dismiss();
                      },
                    })
                  }
                >
                  <Button.Label>
                    {save.isPending ? 'Confirmando…' : 'Confirmar endereço'}
                  </Button.Label>
                </Button.Root>
              </>
            ) : (
              !loading && (
                <Text
                  accessibilityRole="alert"
                  style={[styles.details, errorColor]}
                >
                  CEP não encontrado. Confira os oito números.
                </Text>
              )
            )}
            <InlineButton
              label={suggestion ? 'Não, digitar meu CEP' : 'Editar CEP'}
              disabled={save.isPending}
              onPress={dismiss}
              icon={
                <SymbolView
                  name={{
                    ios: 'arrow.left',
                    android: 'arrow_back',
                    web: 'arrow_back',
                  }}
                  size={18}
                  tintColor={colors.brand}
                  aria-hidden
                />
              }
            />
          </>
        )}
      </BottomModal.Content>
    </BottomModal.Root>
  );
}

function MissingAddressField({
  label,
  value,
  onChangeText,
  disabled,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  disabled: boolean;
}) {
  const colors = useTheme();
  return (
    <BottomModal.Field
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={colors.textPlaceholder}
      selectionColor={colors.brand}
      value={value}
      onChangeText={onChangeText}
      editable={!disabled}
      style={[
        styles.field,
        { backgroundColor: colors.backgroundElement, color: colors.text },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 44,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontFamily: font.sans[400],
    fontSize: 16,
  },
  header: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 48 },
  close: {
    position: 'absolute',
    left: 0,
  },
  sections: { gap: 12 },
  details: { fontFamily: font.sans[400], fontSize: 16 },
});
