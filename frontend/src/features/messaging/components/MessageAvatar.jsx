import ProfileAvatar from '../../account/avatars/ProfileAvatar';
export default function MessageAvatar({ name, avatar }) {
  return <ProfileAvatar avatar={avatar} name={name} className="rm-message-avatar" />;
}
