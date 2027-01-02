import { useState } from 'react';
import { Keyboard } from 'react-native';

import { CheckoutAddressStep } from '@/components/checkout-address-step';
import { CheckoutPostalCodeModal } from '@/components/checkout-postal-code-modal';
import { Input } from '@/components/ui/input';
import {
  type AddressDetails,
  formatPostalCode,
  isCompletePostalCode,
} from '@/models/postal-code';

export function PostalCodeStep({
  streetNumber,
  canConfirm,
  onConfirm,
  onComplete,
  onBack,
}: {
  streetNumber?: string;
  canConfirm?: boolean;
  onConfirm?: (address: AddressDetails) => Promise<void>;
  onComplete: (address: AddressDetails) => void;
  onBack: () => void;
}) {
  const [postalCode, setPostalCode] = useState('');
  const [touched, setTouched] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const error =
    touched && !isCompletePostalCode(postalCode)
      ? 'Digite os 8 números do CEP.'
      : undefined;

  function changePostalCode(text: string) {
    const next = formatPostalCode(text);
    if (next === postalCode) return;
    setPostalCode(next);
    if (isCompletePostalCode(next)) {
      Keyboard.dismiss();
      setReviewing(true);
    } else {
      setReviewing(false);
    }
  }

  function finishReview(confirmed?: AddressDetails) {
    setPostalCode('');
    setTouched(false);
    setReviewing(false);
    if (confirmed) onComplete(confirmed);
  }

  return (
    <>
      <CheckoutAddressStep
        title="Digite seu CEP"
        backDisabled={reviewing}
        onBack={onBack}
      >
        <Input.Root
          label="Seu CEP"
          error={error}
          hint="Com seu CEP, encontramos o endereço para você conferir antes de confirmar o pedido."
        >
          <CheckoutAddressStep.Field
            value={postalCode}
            onChangeText={changePostalCode}
            editable={!reviewing}
            onBlur={() => setTouched(true)}
            autoComplete="postal-code"
            keyboardType="number-pad"
            returnKeyType="done"
            placeholder="00000-000"
          />
          <Input.Error />
          <Input.Hint />
        </Input.Root>
      </CheckoutAddressStep>
      {reviewing && (
        <CheckoutPostalCodeModal
          postalCode={postalCode}
          streetNumber={streetNumber}
          canConfirm={canConfirm}
          onConfirm={onConfirm}
          onDismiss={finishReview}
        />
      )}
    </>
  );
}
