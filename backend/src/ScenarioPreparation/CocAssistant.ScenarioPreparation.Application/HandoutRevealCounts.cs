namespace CocAssistant.ScenarioPreparation.Application;

/// <summary>
/// How many Investigators present a Handout Mention's Reveals reached, for the Scene read (specs/mentions/spec.md, Resolution; PBI-MEN-004 D2).
/// Non-null only when the Mention is a Handout resolved under its stored owner, the owner is this Scene or an Item this Scene links,
/// the Handout is Player-facing, and the Scene is Active or Finished. Otherwise null. The value counts the distinct Investigators
/// present who are recipients of any Reveal in this Scene whose subject is this Handout. Pure: SceneService.ToDetailAsync applies it
/// to every resolved Mention; visibility comes from the Scene and the linked Items, with no extra query.
/// </summary>
public static class HandoutRevealCounts
{
    public static int? ForMention(Scene scene, IReadOnlyList<Item> linkedItems, ResolvedKeeperNotesMention mention)
    {
        if (mention.TargetType != MentionTargetType.Handout || mention.Name is null)
        {
            return null;
        }

        if (scene.Status is not (SceneStatus.Active or SceneStatus.Finished))
        {
            return null;
        }

        if (FindHandout(scene, linkedItems, mention) is not { Visibility: HandoutVisibility.PlayerFacing })
        {
            return null;
        }

        var present = scene.InvestigatorsPresent.ToHashSet();
        return scene.Reveals
            .Where(reveal => reveal.SubjectType == RevealSubjectType.Handout && reveal.SubjectId == mention.TargetId)
            .SelectMany(reveal => reveal.RecipientIds)
            .Where(present.Contains)
            .Distinct()
            .Count();
    }

    private static Handout? FindHandout(Scene scene, IReadOnlyList<Item> linkedItems, ResolvedKeeperNotesMention mention)
    {
        if (mention.OwnerType == MentionOwnerType.Scene && mention.OwnerId == scene.Id)
        {
            return scene.Handouts.FirstOrDefault(handout => handout.Id == mention.TargetId);
        }

        if (mention.OwnerType == MentionOwnerType.Item && mention.OwnerId is not null)
        {
            return linkedItems
                .Where(item => item.Id == mention.OwnerId)
                .SelectMany(item => item.Handouts)
                .FirstOrDefault(handout => handout.Id == mention.TargetId);
        }

        return null;
    }
}
