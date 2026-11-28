namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>The Scene read carries the Investigators present and the Mention names resolved from the Keeper notes (PBI-MEN-001 D2).</summary>
public class SceneMentionResolutionTests
{
    private readonly ScenarioPreparationTestBuilder _builder = new();

    private static string Mention(string targetType, Guid targetId, string name, string? ownerType = null, Guid? ownerId = null)
    {
        var owner = ownerType is null ? string.Empty : $",\"ownerType\":\"{ownerType}\",\"ownerId\":\"{ownerId}\"";
        return $"{{\"type\":\"mention\",\"version\":1,\"targetType\":\"{targetType}\",\"targetId\":\"{targetId}\",\"lastKnownName\":\"{name}\"{owner}}}";
    }

    private static string Notes(params string[] children) =>
        $"{{\"root\":{{\"type\":\"root\",\"children\":[{{\"type\":\"paragraph\",\"children\":[{string.Join(",", children)}]}}]}}}}";

    private async Task<Guid> CreateScenarioAsync(Guid campaignId, string title)
    {
        using var context = _builder.Fixture.CreateContext();
        return (await _builder.CreateService(context).CreateAsync(campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, title, null, CancellationToken.None)).Scenario!.Id;
    }

    [Fact]
    public async Task Given_a_scene_with_mentions_When_reading_Then_each_resolves_to_its_current_name_with_its_owner()
    {
        var campaignId = _builder.CampaignId;
        var scenarioId = await CreateScenarioAsync(campaignId, "The Haunting");
        var humanNpc = await _builder.CreateHumanNpcAsync(campaignId);
        var item = await _builder.CreateItemAsync(campaignId);
        var itemHandout = await _builder.AddItemHandoutAsync(campaignId, item.Id);
        var investigatorId = Guid.NewGuid();
        _builder.InvestigatorNames.Register(campaignId, new Dictionary<Guid, string> { [investigatorId] = "Harvey Walters" });

        var notes = Notes(
            Mention("Investigator", investigatorId, "Harvey Walters"),
            Mention("HumanNpc", humanNpc.Id, "Mr. Knott"),
            Mention("Item", item.Id, "The diary"),
            Mention("Handout", itemHandout.Id, "The last entry", "Item", item.Id));
        var scene = await _builder.CreateSceneAsync(campaignId, scenarioId, "The Corbitt House", "Arkham", notes);
        var sceneHandout = await _builder.AddHandoutAsync(campaignId, scenarioId, scene.Id);

        using var context = _builder.Fixture.CreateContext();
        var read = await _builder.CreateSceneService(context).GetAsync(campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, scenarioId, scene.Id, CancellationToken.None);

        Assert.NotNull(read);
        Assert.Empty(read.InvestigatorsPresent);
        Assert.Equal(
            [
                new ResolvedKeeperNotesMention(MentionTargetType.Investigator, investigatorId, null, null, "Harvey Walters"),
                new ResolvedKeeperNotesMention(MentionTargetType.HumanNpc, humanNpc.Id, null, null, "Mr. Knott"),
                new ResolvedKeeperNotesMention(MentionTargetType.Item, item.Id, null, null, "Walter Corbitt's diary"),
                new ResolvedKeeperNotesMention(MentionTargetType.Handout, itemHandout.Id, MentionOwnerType.Item, item.Id, "The last entry"),
            ],
            read.KeeperNotesMentions);
        Assert.Equal(sceneHandout.Id, read.Handouts.Single().Id);
    }

    [Fact]
    public async Task Given_a_renamed_item_When_reading_Then_its_mention_shows_the_new_name()
    {
        var campaignId = _builder.CampaignId;
        var scenarioId = await CreateScenarioAsync(campaignId, "The Haunting");
        var item = await _builder.CreateItemAsync(campaignId);
        var scene = await _builder.CreateSceneAsync(campaignId, scenarioId, "The Corbitt House", "Arkham", Notes(Mention("Item", item.Id, "The diary")));

        using (var context = _builder.Fixture.CreateContext())
        {
            var stored = await _builder.CreateItemService(context).GetAsync(campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, item.Id, CancellationToken.None);
            var edited = await _builder.CreateItemService(context).EditAsync(campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, item.Id, "Walter Corbitt's diary", stored!.PlayerFacingDescription, null, CancellationToken.None);
            Assert.Equal(ItemWriteOutcome.Saved, edited.Outcome);
        }

        var read = await _builder.GetSceneAsync(campaignId, scenarioId, scene.Id);

        Assert.Equal([new ResolvedKeeperNotesMention(MentionTargetType.Item, item.Id, null, null, "Walter Corbitt's diary")], read!.KeeperNotesMentions);
    }

    [Fact]
    public async Task Given_a_deleted_profile_When_reading_Then_its_mention_resolves_to_null()
    {
        var campaignId = _builder.CampaignId;
        var scenarioId = await CreateScenarioAsync(campaignId, "The Haunting");
        var humanNpc = await _builder.CreateHumanNpcAsync(campaignId);
        var scene = await _builder.CreateSceneAsync(campaignId, scenarioId, "Meeting Knott", "Arkham", Notes(Mention("HumanNpc", humanNpc.Id, "Mr. Knott")));

        using (var context = _builder.Fixture.CreateContext())
        {
            var deleted = await _builder.CreateHumanNpcService(context).DeleteAsync(campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, humanNpc.Id, CancellationToken.None);
            Assert.Equal(HumanNpcDeleteOutcome.Deleted, deleted);
        }

        var read = await _builder.GetSceneAsync(campaignId, scenarioId, scene.Id);

        Assert.Equal([new ResolvedKeeperNotesMention(MentionTargetType.HumanNpc, humanNpc.Id, null, null, null)], read!.KeeperNotesMentions);
    }

    [Fact]
    public async Task Given_a_mention_of_a_deleted_target_When_saving_notes_Then_the_save_is_accepted()
    {
        var campaignId = _builder.CampaignId;
        var scenarioId = await CreateScenarioAsync(campaignId, "The Haunting");
        var item = await _builder.CreateItemAsync(campaignId);
        var scene = await _builder.CreateSceneAsync(campaignId, scenarioId, "The Corbitt House");

        using (var context = _builder.Fixture.CreateContext())
        {
            var deleted = await _builder.CreateItemService(context).DeleteAsync(campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, item.Id, CancellationToken.None);
            Assert.Equal(ItemDeleteOutcome.Deleted, deleted);
        }

        using (var context = _builder.Fixture.CreateContext())
        {
            var saved = await _builder.CreateKeeperNotesService(context).SaveAsync(
                campaignId, ScenarioPreparationTestBuilder.KeeperAccountId, scenarioId, scene.Id, Notes(Mention("Item", item.Id, "Walter's ring")), 0, CancellationToken.None);
            Assert.Equal(SceneKeeperNotesWriteOutcome.Saved, saved.Outcome);
        }
    }
}
