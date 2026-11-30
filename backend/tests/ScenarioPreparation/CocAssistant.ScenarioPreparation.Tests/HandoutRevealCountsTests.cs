namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>A Handout Mention's Reveal count on the Scene read (specs/mentions/spec.md, Resolution; PBI-MEN-004 D2).</summary>
public class HandoutRevealCountsTests
{
    private static readonly Guid CampaignId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid Harvey = SceneStartExtensions.Harvey;
    private static readonly Guid Lucy = SceneStartExtensions.Lucy;
    private static readonly Guid Cy = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000003");
    private static readonly DateTimeOffset Now = new(2026, 11, 30, 12, 0, 0, TimeSpan.Zero);
    private static readonly Scenario TheHaunting = Scenario.Create(CampaignId, "The Haunting", null, 1, Now).Scenario!;

    private const string Entry = "{\"root\":{\"type\":\"root\",\"children\":[{\"type\":\"paragraph\",\"children\":[{\"type\":\"text\",\"text\":\"The last entry\"}]}]}}";
    private const string Description = "{\"root\":{\"type\":\"root\",\"children\":[{\"type\":\"paragraph\",\"children\":[{\"type\":\"text\",\"text\":\"A leather diary\"}]}]}}";

    private static Scene ActiveScene(params Guid[] present)
    {
        var scene = Scene.Create(TheHaunting, "The Corbitt House", "Arkham", null, 1, Now).Scene!;
        Assert.Equal(SceneTransitionOutcome.Transitioned, scene.Start(Now, present, [Harvey, Lucy, Cy]));
        return scene;
    }

    private static ResolvedKeeperNotesMention SceneHandoutMention(Scene scene, Guid handoutId, string? name) =>
        new(MentionTargetType.Handout, handoutId, MentionOwnerType.Scene, scene.Id, null, name, null);

    [Fact]
    public void Given_an_Active_Scene_with_a_Handout_revealed_to_two_of_three_present_When_counting_Then_two()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;
        Assert.Equal(RevealOutcome.Revealed, scene.Reveal(new RevealSubject(RevealSubjectType.Handout, handoutId), [Harvey, Lucy], Now).Outcome);

        Assert.Equal(2, HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Diary page")));
    }

    [Fact]
    public void Given_a_recipient_no_longer_present_When_counting_Then_only_present_recipients_count()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;
        Assert.Equal(RevealOutcome.Revealed, scene.Reveal(new RevealSubject(RevealSubjectType.Handout, handoutId), [Harvey, Lucy], Now).Outcome);
        Assert.Equal(SceneTransitionOutcome.Transitioned, scene.ReplaceInvestigatorsPresent([Harvey, Cy], [Harvey, Lucy, Cy]));

        Assert.Equal(1, HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Diary page")));
    }

    [Fact]
    public void Given_two_Reveals_to_the_same_Investigator_When_counting_Then_they_count_once()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;
        Assert.Equal(RevealOutcome.Revealed, scene.Reveal(new RevealSubject(RevealSubjectType.Handout, handoutId), [Harvey], Now).Outcome);
        Assert.Equal(RevealOutcome.Revealed, scene.Reveal(new RevealSubject(RevealSubjectType.Handout, handoutId), [Harvey], Now.AddMinutes(1)).Outcome);

        Assert.Equal(1, HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Diary page")));
    }

    [Fact]
    public void Given_a_Player_facing_Handout_of_a_linked_Item_When_counting_Then_it_is_counted()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var item = Item.Create(CampaignId, "Walter Corbitt's diary", Description, null, Now).Item!;
        var handoutId = item.AddHandout(HandoutKind.Text, HandoutVisibility.PlayerFacing, "The last entry", Entry, Now).Handout!.Id;
        scene.LinkItem(item.Id, itemInCampaign: true, Now);
        Assert.Equal(RevealOutcome.Revealed, scene.Reveal(new RevealSubject(RevealSubjectType.Handout, handoutId), [Harvey], Now, [item]).Outcome);

        var mention = new ResolvedKeeperNotesMention(MentionTargetType.Handout, handoutId, MentionOwnerType.Item, item.Id, null, "The last entry", null);

        Assert.Equal(1, HandoutRevealCounts.ForMention(scene, [item], mention));
    }

    [Fact]
    public void Given_a_Finished_Scene_When_counting_Then_it_counts_against_the_present_list_as_finished()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;
        Assert.Equal(RevealOutcome.Revealed, scene.Reveal(new RevealSubject(RevealSubjectType.Handout, handoutId), [Harvey, Lucy], Now).Outcome);
        Assert.Equal(SceneTransitionOutcome.Transitioned, scene.Finish(Now.AddMinutes(30)));

        Assert.Equal(2, HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Diary page")));
    }

    [Fact]
    public void Given_an_Active_Scene_with_no_Reveals_When_counting_Then_zero()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;

        Assert.Equal(0, HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Diary page")));
    }

    [Fact]
    public void Given_a_Keeper_facing_Handout_When_counting_Then_null()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.KeeperFacing, "Corbitt's plan", Entry, Now).Handout!.Id;

        Assert.Null(HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Corbitt's plan")));
    }

    [Fact]
    public void Given_a_Handout_of_another_Scene_When_counting_Then_null()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;

        var mention = new ResolvedKeeperNotesMention(MentionTargetType.Handout, handoutId, MentionOwnerType.Scene, Guid.NewGuid(), null, "Diary page", null);

        Assert.Null(HandoutRevealCounts.ForMention(scene, [], mention));
    }

    [Fact]
    public void Given_a_Handout_of_an_unlinked_Item_When_counting_Then_null()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var item = Item.Create(CampaignId, "Walter Corbitt's diary", Description, null, Now).Item!;
        var handoutId = item.AddHandout(HandoutKind.Text, HandoutVisibility.PlayerFacing, "The last entry", Entry, Now).Handout!.Id;

        var mention = new ResolvedKeeperNotesMention(MentionTargetType.Handout, handoutId, MentionOwnerType.Item, item.Id, null, "The last entry", null);

        Assert.Null(HandoutRevealCounts.ForMention(scene, [], mention));
    }

    [Fact]
    public void Given_a_Prepared_Scene_When_counting_Then_null()
    {
        var scene = Scene.Create(TheHaunting, "The Corbitt House", "Arkham", null, 1, Now).Scene!;
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;

        Assert.Null(HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, "Diary page")));
    }

    [Fact]
    public void Given_an_unresolved_Handout_When_counting_Then_null()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);
        var handoutId = scene.AddHandout(HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, "Diary page", Entry, Now).Handout!.Id;

        Assert.Null(HandoutRevealCounts.ForMention(scene, [], SceneHandoutMention(scene, handoutId, null)));
    }

    [Fact]
    public void Given_a_non_Handout_target_When_counting_Then_null()
    {
        var scene = ActiveScene(Harvey, Lucy, Cy);

        var mention = new ResolvedKeeperNotesMention(MentionTargetType.Investigator, Harvey, null, null, null, "Harvey Walters", null);

        Assert.Null(HandoutRevealCounts.ForMention(scene, [], mention));
    }
}
