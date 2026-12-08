import { SINGLE, editable } from "@perafly/site";
import { Notice } from "@/components/site/Notice";
import { Picture } from "@/components/site/Picture";
import { Sections } from "@/components/site/Sections";
import { SmartLink } from "@/components/site/SmartLink";
import { getHome } from "@/lib/content";

/*
 * The home page is one record: the `home` single. Visitors get its published version; in a draft preview the same
 * call returns the draft. `edit(...)` ties each element to its field, so a click on it in Studio opens that field.
 */
export default async function HomePage() {
    const home = await getHome();
    if (!home) {
        return (
            <Notice title="The home page has no content yet">
                <p>
                    Create the collections with <code>perafly data apply content/schema.json</code>, then fill them with <code>npm run seed</code> or write
                    the page in Studio (<code>perafly studio</code>).
                </p>
            </Notice>
        );
    }
    const edit = editable("home", SINGLE);
    return (
        <>
            <section className="hero">
                <div className="hero-head">
                    {home.eyebrow ? (
                        <p className="eyebrow" {...edit("eyebrow")}>
                            {home.eyebrow}
                        </p>
                    ) : null}
                    <h1 {...edit("title")}>{home.title}</h1>
                </div>
                <div className="hero-body">
                    {home.lead ? (
                        <p className="lead" {...edit("lead")}>
                            {home.lead}
                        </p>
                    ) : null}
                    {home.cta ? <SmartLink link={home.cta} className="button" {...edit("cta")} /> : null}
                </div>
                {home.hero ? <Picture image={home.hero} className="hero-image" priority {...edit("hero")} /> : null}
            </section>
            <Sections sections={home.sections ?? []} edit={edit} />
        </>
    );
}
