import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "Log in" };
export const revalidate = 600;

const LoginPage = () => <AuthForm />;

export default LoginPage;
