import { Logo } from "@/components/ui/logo";
import { sendOtp } from "@/lib/api";
import { useAuthStore } from "@/store/auth-store";
import { ApiCode, type LoginMethod } from "@/types/chat";
import {
  Button,
  FieldError,
  Input,
  InputOTP,
  type InputOTPRef,
  Label,
  REGEXP_ONLY_DIGITS,
  Spinner,
  TextField,
  useToast,
} from "heroui-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Web reference: base-ui/core/auth/{OtpLoginForm,AccountLoginForm}.tsx. WeChat login needs the
// WeChat OpenSDK (POST /auth/wechat/app-login), which is not bundled, so it is not offered here.

const RESEND_COOLDOWN_S = 60;
const OTP_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function loginErrorMessage(code: number, method: LoginMethod): string {
  switch (code) {
    case ApiCode.Credential:
      return method === "otp"
        ? "Incorrect or expired code."
        : "Incorrect email or password.";
    case ApiCode.AuthAbsent:
      return "This account has no password. Sign in with an email code instead.";
    case ApiCode.Input:
      return "Please check your input.";
    case ApiCode.TooManyRequest:
      return "Too many attempts. Please try again later.";
    default:
      return "Unable to sign in. Please check your network and try again.";
  }
}

function OtpForm({
  email,
  emailValid,
}: {
  email: string;
  emailValid: boolean;
}) {
  const login = useAuthStore((s) => s.login);
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");
  const otpRef = useRef<InputOTPRef>(null);
  // Bumped to request focus on the OTP input. Focus runs in an effect because on the first send
  // the input only mounts on the re-render after `sent` flips.
  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => {
    if (focusRequest > 0) otpRef.current?.focus();
  }, [focusRequest]);

  // Resend countdown, started whenever a code is issued.
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const sendCode = async () => {
    if (!emailValid || sending || countdown > 0) return;
    setSending(true);
    setError("");
    try {
      await sendOtp(email.trim());
      setSent(true);
      setCountdown(RESEND_COOLDOWN_S);
      setFocusRequest((n) => n + 1);
      toast.show({ label: "Verification code sent", variant: "success" });
    } catch {
      setError("Failed to send the code. Please try again later.");
    } finally {
      setSending(false);
    }
  };

  const submit = async (value = code) => {
    if (value.length !== OTP_LENGTH || pending) return;
    setPending(true);
    setError("");
    const result = await login({
      method: "otp",
      credential: { email: email.trim(), code: value },
    });
    setPending(false);
    if (result !== ApiCode.OK) {
      setError(loginErrorMessage(result, "otp"));
      setCode("");
      setFocusRequest((n) => n + 1);
    }
  };

  return (
    <View className="gap-4">
      <Button
        variant="secondary"
        isDisabled={!emailValid || sending || countdown > 0}
        onPress={sendCode}
      >
        {sending && <Spinner size="sm" />}
        <Button.Label>
          {countdown > 0
            ? `Resend in ${countdown}s`
            : sent
              ? "Resend code"
              : "Send code"}
        </Button.Label>
      </Button>

      {sent && (
        <View className="gap-2">
          <Label>Verification code</Label>
          <InputOTP
            ref={otpRef}
            maxLength={OTP_LENGTH}
            pattern={REGEXP_ONLY_DIGITS}
            value={code}
            onChange={setCode}
            onComplete={(value) => void submit(value)}
            isDisabled={pending}
            // Let iOS/Android suggest the received code above the keyboard.
            textInputProps={{
              autoComplete: "one-time-code",
              textContentType: "oneTimeCode",
            }}
          >
            <InputOTP.Group>
              {({ slots }) => (
                <>
                  {slots.map((slot) => (
                    <InputOTP.Slot key={slot.index} index={slot.index} />
                  ))}
                </>
              )}
            </InputOTP.Group>
          </InputOTP>
        </View>
      )}

      {!!error && <Text className="text-sm text-danger">{error}</Text>}

      {sent && (
        <Button
          isDisabled={code.length !== OTP_LENGTH || pending}
          onPress={() => void submit()}
        >
          {pending && <Spinner size="sm" />}
          <Button.Label>Sign in</Button.Label>
        </Button>
      )}
    </View>
  );
}

function PasswordForm({
  email,
  emailValid,
}: {
  email: string;
  emailValid: boolean;
}) {
  const login = useAuthStore((s) => s.login);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!emailValid || !password || pending) return;
    setPending(true);
    setError("");
    const result = await login({
      method: "password",
      credential: { email: email.trim(), password },
    });
    setPending(false);
    if (result !== ApiCode.OK) {
      setError(loginErrorMessage(result, "password"));
    }
  };

  return (
    <View className="gap-4">
      <TextField isRequired>
        <Label>Password</Label>
        <Input
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
      </TextField>

      {!!error && <Text className="text-sm text-danger">{error}</Text>}

      <Button
        isDisabled={!emailValid || !password || pending}
        onPress={() => void submit()}
      >
        {pending && <Spinner size="sm" />}
        <Button.Label>Sign in</Button.Label>
      </Button>
    </View>
  );
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState<LoginMethod>("otp");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const emailValid = EMAIL_PATTERN.test(email.trim());

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="w-full max-w-sm self-center gap-6">
          <View className="gap-1">
            <View className="py-4">
              <Logo />
            </View>
            <Text className="text-sm text-muted">
              {method === "otp"
                ? "Sign in with your email. New accounts are created automatically."
                : "Sign in with your email and password."}
            </Text>
          </View>

          <TextField isRequired isInvalid={touched && !!email && !emailValid}>
            <Label>Email</Label>
            <Input
              value={email}
              onChangeText={setEmail}
              onBlur={() => setTouched(true)}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
            />
            <FieldError>Please enter a valid email address.</FieldError>
          </TextField>

          {method === "otp" ? (
            <OtpForm email={email} emailValid={emailValid} />
          ) : (
            <PasswordForm email={email} emailValid={emailValid} />
          )}

          <View className="py-2 flex flex-col gap-1 items-center">
            {method === "password" && (
              <Text className="text-muted text-sm">
                {"Forgot your password or don't have an account?"}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => setMethod(method === "otp" ? "password" : "otp")}
            >
              <Text className="text-sm text-accent">
                {method === "otp"
                  ? "Use a password instead"
                  : "Sign in with an otp code"}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
