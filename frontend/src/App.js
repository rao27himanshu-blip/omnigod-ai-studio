import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppShell from "@/layouts/AppShell";
import Landing from "@/pages/Landing";
import Login, { Signup } from "@/pages/Login";
import AuthCallback from "@/pages/AuthCallback";
import Home from "@/pages/Home";
import Chat from "@/pages/Chat";
import PromptImprover from "@/pages/PromptImprover";
import CodeGenerator from "@/pages/CodeGenerator";
import BlogWriter from "@/pages/BlogWriter";
import YouTubeScript from "@/pages/YouTubeScript";
import ImagePrompt from "@/pages/ImagePrompt";
import ChatHistory from "@/pages/ChatHistory";
import Tools from "@/pages/Tools";
import Settings from "@/pages/Settings";
import Profile from "@/pages/Profile";
import ApiKeys from "@/pages/ApiKeys";
import Agents from "@/pages/Agents";
import Workflows from "@/pages/Workflows";

function RouterRoot() {
  const location = useLocation();
  // Detect OAuth callback synchronously during render to prevent race conditions
  if (location.hash?.includes("session_id=")) {
    return <AuthCallback />;
  }
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<Home />} />
        <Route path="chat" element={<Chat />} />
        <Route path="prompt-improver" element={<PromptImprover />} />
        <Route path="code-generator" element={<CodeGenerator />} />
        <Route path="blog-writer" element={<BlogWriter />} />
        <Route path="youtube-script" element={<YouTubeScript />} />
        <Route path="image-prompt" element={<ImagePrompt />} />
        <Route path="history" element={<ChatHistory />} />
        <Route path="tools" element={<Tools />} />
        <Route path="agents" element={<Agents />} />
        <Route path="agents/:slug" element={<Agents />} />
        <Route path="workflows" element={<Workflows />} />
        <Route path="settings" element={<Settings />} />
        <Route path="profile" element={<Profile />} />
        <Route path="api-keys" element={<ApiKeys />} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RouterRoot />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
