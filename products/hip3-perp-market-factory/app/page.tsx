import { LaunchConsole } from "../components/LaunchConsole";
import { defaultLaunchProfile } from "../config/launch-profile";

export default function Page() {
  return <LaunchConsole profile={defaultLaunchProfile} />;
}
