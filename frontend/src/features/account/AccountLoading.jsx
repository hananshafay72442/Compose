import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import styles from './Account.module.css';
import avatars from './avatars/ProfileAvatar.module.css';
import { avatarOptions } from './avatars/avatarOptions';

function FieldLoading({ multiline = false, hint }) {
    return <div className={styles.field}>
        <SkeletonBar width={98} height={12} /><SkeletonBar width="100%" height={multiline ? 78 : 44} shape="control" />
        {hint && <SkeletonBar className={styles.hint} width={hint} height={11} />}
    </div>;
}

export function ProfileLoading() {
    return <Skeleton label="Loading profile">
        <div className={styles.profileHead}>
            <span className={styles.profileAvatarLoading}><SkeletonBar width="100%" height="100%" shape="control" /></span>
            <div className="compose-skeleton-lines"><SkeletonBar width={124} height={23} /><SkeletonBar width={182} height={12} /></div>
        </div>
        <div className={styles.card}>
            <div className="compose-skeleton-lines">
                <SkeletonBar width={112} height={13} />
                <div className={avatars.choices}>
                    {[{ id: 'initials' }, ...avatarOptions].map(({ id }) => <span className={avatars.choiceLoading} key={id}>
                        <SkeletonBar width={36} height={36} shape="round" />
                    </span>)}
                </div>
            </div>
            <FieldLoading /><FieldLoading multiline hint={36} /><FieldLoading hint={108} />
            <SkeletonBar width={105} height={44} shape="control" />
        </div>
        {[132, 165, 84, 115].map((width, index) => <div className={`${styles.card}${index === 3 ? ` ${styles.dangerZone}` : ''}`} key={width}>
            <SkeletonBar width={110} height={16} />
            <SkeletonBar width="62%" height={12} />
            <SkeletonBar width={width} height={44} shape="control" />
        </div>)}
    </Skeleton>;
}

function ToggleLoading({ width, description }) {
    return <div className={styles.toggle}>
        <div className="compose-skeleton-lines">
            <SkeletonBar width={width} height={14} />
            <SkeletonBar width={description} height={12} />
        </div>
        <SkeletonBar width={42} height={24} shape="pill" />
    </div>;
}

export function SettingsLoading({ user }) {
    const addPassword = !user.hasPassword && user.googleLinked;
    return <Skeleton label="Loading settings">
        <div className={styles.card}>
            <div className={styles.integrationHead}>
                <div className="compose-skeleton-lines"><SkeletonBar width={124} height={16} /><SkeletonBar width={340} height={12} /></div>
                <SkeletonBar width={91} height={23} shape="pill" />
            </div>
            <SkeletonBar width={166} height={44} shape="control" />
            <div className={styles.integrationRepos}>
                <div className={styles.integrationHead}><SkeletonBar width={119} height={16} /><SkeletonBar width={72} height={44} shape="control" /></div>
                <SkeletonBar width="75%" height={12} />
                <SkeletonBar width="61%" height={12} />
            </div>
        </div>
        {(user.hasPassword || addPassword) && <div className={styles.card}>
            <SkeletonBar width={127} height={17} />
            {addPassword && <SkeletonBar width="65%" height={12} />}
            {(!addPassword || user.recentlyAuthenticated !== false) && <>
                {user.hasPassword && <FieldLoading />}<FieldLoading /><FieldLoading />
            </>}
            <SkeletonBar width={134} height={44} shape="control" />
        </div>}
        <div className={styles.card}>
            <SkeletonBar width={191} height={17} />
            <ToggleLoading width={121} description={414} />
            <FieldLoading hint={363} />
            <ToggleLoading width={164} description={392} />
            <ToggleLoading width={151} description={435} />
            <FieldLoading hint={418} />
            <SkeletonBar width={110} height={44} shape="control" />
        </div>
        <div className={styles.card}>
            <SkeletonBar width={157} height={17} />
            <div className="compose-skeleton-lines"><SkeletonBar width="100%" height={12} /><SkeletonBar width="90%" height={12} /><SkeletonBar width="66%" height={12} /></div>
            <ToggleLoading width={105} description={267} />
            <SkeletonBar width="71%" height={12} />
        </div>
    </Skeleton>;
}
