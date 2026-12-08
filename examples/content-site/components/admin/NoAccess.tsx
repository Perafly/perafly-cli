/** For a page the signed-in user's role does not open. The API would refuse the calls anyway; this says so kindly */
export function NoAccess({ what }: { what: string }) {
    return (
        <section className="notice">
            <h1>Your role does not include this</h1>
            <div className="notice-body">
                <p>Only people whose role manages users can {what}.</p>
            </div>
        </section>
    );
}
