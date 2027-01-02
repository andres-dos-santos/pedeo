import { useState } from 'react';
import { Keyboard } from 'react-native';

import { CheckoutAddressStep } from '@/components/checkout-address-step';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isStreetNumber } from '@/models/postal-code';

export function StreetNumberStep({
  initialNumber,
  onContinue,
  onBack,
  saving,
  error,
}: {
  initialNumber?: string;
  onContinue: (number: string) => void;
  onBack?: () => void;
  saving?: boolean;
  error?: string;
}) {
  const [value, setValue] = useState(
    isStreetNumber(initialNumber) ? initialNumber : '',
  );
  const [submitted, setSubmitted] = useState(false);
  const streetNumber = value.trim();
  const hasValue = !!streetNumber;
  const valid = isStreetNumber(streetNumber);

  function submit() {
    if (!hasValue || saving) return;
    setSubmitted(true);
    if (!valid) return;
    Keyboard.dismiss();
    onContinue(streetNumber);
  }

  return (
    <CheckoutAddressStep
      title="Digite o número da residência"
      onBack={onBack}
      backDisabled={saving}
      footer={
        <Button.Root disabled={!hasValue || saving} onPress={submit}>
          <Button.Label>{saving ? 'Salvando…' : 'Continuar'}</Button.Label>
        </Button.Root>
      }
    >
      <Input.Root
        label="Número da residência"
        hint="É o número que identifica a casa ou o prédio na rua."
        error={
          submitted && hasValue && !valid
            ? 'Informe um número válido, como 123 ou 123A.'
            : error
        }
      >
        <CheckoutAddressStep.Field
          value={value}
          editable={!saving}
          onChangeText={setValue}
          placeholder="123"
          keyboardType="numbers-and-punctuation"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={submit}
        />
        <Input.Error />
        <Input.Hint />
      </Input.Root>
    </CheckoutAddressStep>
  );
}
