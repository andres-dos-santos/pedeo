import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { SymbolView } from 'expo-symbols';
import {
  type ComponentProps,
  type PropsWithChildren,
  type ReactNode,
  type RefObject,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  TextInput,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { HeaderTitle } from '@/components/ui/h2';
import { useTheme } from '@/hooks/use-theme';

const ModalRef = createContext<RefObject<BottomSheetModal | null> | null>(null);

function useModalRef() {
  const ref = useContext(ModalRef);
  if (!ref)
    throw new Error('BottomModal parts must be inside BottomModal.Root');
  return ref;
}

function Root({ children }: PropsWithChildren) {
  const ref = useRef<BottomSheetModal>(null);
  return <ModalRef.Provider value={ref}>{children}</ModalRef.Provider>;
}

function Trigger({ onPress, ...props }: ComponentProps<typeof Pressable>) {
  const ref = useModalRef();
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      onPress={(event) => {
        onPress?.(event);
        ref.current?.present();
      }}
    />
  );
}

function Close({
  accessibilityLabel = 'Fechar painel',
  disabled,
  style,
}: {
  accessibilityLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const ref = useModalRef();
  const colors = useTheme();
  return (
    <Button.Root
      variant="icon"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={() => ref.current?.dismiss()}
      style={[styles.close, style]}
    >
      <SymbolView
        name={{ ios: 'xmark', android: 'close', web: 'close' }}
        size={18}
        tintColor={colors.brand}
        aria-hidden
      />
    </Button.Root>
  );
}

function Content({
  children,
  autoPresent,
  showHandle = true,
  locked = false,
  backdropAccessibilityHint = 'Fecha o painel sem confirmar.',
  onDismiss,
}: {
  children: (dismiss: () => void) => ReactNode;
  autoPresent?: boolean;
  showHandle?: boolean;
  locked?: boolean;
  backdropAccessibilityHint?: string;
  onDismiss?: () => void;
}) {
  const ref = useModalRef();
  const colors = useTheme();
  const insets = useSafeAreaInsets();

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        style={[props.style, { backgroundColor: colors.backdrop }]}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior={locked ? 'none' : 'close'}
        accessible={!locked}
        accessibilityRole={locked ? null : 'button'}
        accessibilityLabel={locked ? null : 'Fechar painel'}
        accessibilityHint={locked ? null : backdropAccessibilityHint}
      />
    ),
    [colors.backdrop, locked, backdropAccessibilityHint],
  );

  useEffect(() => {
    if (!autoPresent) return;
    const modal = ref.current;
    modal?.present();
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!locked) modal?.dismiss();
      return true;
    });
    return () => back.remove();
  }, [autoPresent, locked, ref]);

  return (
    <BottomSheetModal
      ref={ref}
      accessible={false}
      onDismiss={onDismiss}
      enablePanDownToClose={!locked}
      enableContentPanningGesture={!locked}
      enableHandlePanningGesture={!locked}
      enableOverDrag={!locked}
      handleComponent={showHandle ? undefined : null}
      backdropComponent={renderBackdrop}
      topInset={insets.top}
      backgroundStyle={{
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.textSecondary }}
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
    >
      <BottomSheetView
        accessibilityViewIsModal
        style={[styles.content, { paddingBottom: 20 + insets.bottom }]}
      >
        {/* The sheet renders its content in a portal outside Root. */}
        <ModalRef.Provider value={ref}>
          {children(() => ref.current?.dismiss())}
        </ModalRef.Provider>
      </BottomSheetView>
    </BottomSheetModal>
  );
}

// Gorhom's native keyboard handler uses a focus API unavailable on web.
const SheetInput = Platform.OS === 'web' ? TextInput : BottomSheetTextInput;

type FieldProps = ComponentProps<typeof TextInput> &
  ComponentProps<typeof BottomSheetTextInput>;

function Field(props: FieldProps) {
  return <SheetInput {...props} allowFontScaling={false} />;
}

export const BottomModal = { Root, Trigger, Content, Title: HeaderTitle, Close, Field };

const styles = StyleSheet.create({
  close: { width: 44, minHeight: 44, padding: 0 },
  content: { padding: 20, gap: 16 },
});
