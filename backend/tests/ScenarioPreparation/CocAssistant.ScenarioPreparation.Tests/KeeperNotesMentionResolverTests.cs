namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>Mention names resolve from the Campaign's directories, scoped to the Campaign (PBI-MEN-001 D3).</summary>
public class KeeperNotesMentionResolverTests
{
    private static readonly Guid CampaignId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid OtherCampaignId = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private static readonly Guid KnottId = Guid.Parse("33333333-3333-3333-3333-333333333333");
    private static readonly Guid GhoulId = Guid.Parse("44444444-4444-4444-4444-444444444444");
    private static readonly Guid HarveyId = Guid.Parse("55555555-5555-5555-5555-555555555555");
    private static readonly Guid DiaryId = Guid.Parse("66666666-6666-6666-6666-666666666666");
    private static readonly Guid DoorId = Guid.Parse("77777777-7777-7777-7777-777777777777");
    private static readonly Guid SceneId = Guid.Parse("88888888-8888-8888-8888-888888888888");

    private sealed class FakeInvestigatorNames : IInvestigatorNames
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyDictionary<Guid, string>> ApprovedNamesAsync(Guid campaignId, CancellationToken cancellationToken)
        {
            Calls++;
            IReadOnlyDictionary<Guid, string> names = campaignId == CampaignId
                ? new Dictionary<Guid, string> { [HarveyId] = "Harvey Walters" }
                : new Dictionary<Guid, string>();
            return Task.FromResult(names);
        }
    }

    private sealed class FakeEntityDirectory : INonPlayerEntityDirectory
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<NonPlayerEntitySummary>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken)
        {
            Calls++;
            IReadOnlyList<NonPlayerEntitySummary> entities = campaignId == CampaignId
                ? [new NonPlayerEntitySummary(KnottId, NonPlayerEntityType.HumanNpc, "Mr. Knott"), new NonPlayerEntitySummary(GhoulId, NonPlayerEntityType.MythosCreature, "Ghoul")]
                : [];
            return Task.FromResult(entities);
        }
    }

    private sealed class FakeItemDirectory : IItemDirectory
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<ItemSummary>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken)
        {
            Calls++;
            IReadOnlyList<ItemSummary> items = campaignId == CampaignId
                ? [new ItemSummary(DiaryId, "Walter Corbitt's diary", 1, null)]
                : [];
            return Task.FromResult(items);
        }
    }

    private sealed class FakeHandoutDirectory : IHandoutDirectory
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<HandoutIdentity>> ListByIdsAsync(Guid campaignId, IReadOnlyCollection<Guid> handoutIds, CancellationToken cancellationToken)
        {
            Calls++;
            IReadOnlyList<HandoutIdentity> handouts = campaignId == CampaignId && handoutIds.Contains(DoorId)
                ? [new HandoutIdentity(DoorId, "The front door", MentionOwnerType.Scene, SceneId)]
                : [];
            return Task.FromResult(handouts);
        }

        public Task<IReadOnlyList<CampaignHandout>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<CampaignHandout>>([]);
    }

    private readonly FakeInvestigatorNames _investigators = new();
    private readonly FakeEntityDirectory _entities = new();
    private readonly FakeItemDirectory _items = new();
    private readonly FakeHandoutDirectory _handouts = new();

    private KeeperNotesMentionResolver Resolver() => new(_investigators, _entities, _items, _handouts);

    private static string Mention(string targetType, Guid targetId, string name, string owner = "") =>
        $"{{\"type\":\"mention\",\"version\":1,\"targetType\":\"{targetType}\",\"targetId\":\"{targetId}\",\"lastKnownName\":\"{name}\"{owner}}}";

    private static string Notes(params string[] children) =>
        $"{{\"root\":{{\"type\":\"root\",\"children\":[{{\"type\":\"paragraph\",\"children\":[{string.Join(",", children)}]}}]}}}}";

    private async Task<IReadOnlyList<ResolvedKeeperNotesMention>> ResolveAsync(Guid campaignId, string? notes) =>
        await Resolver().ResolveAsync(campaignId, notes, CancellationToken.None);

    [Fact]
    public async Task Given_notes_without_mentions_When_resolving_Then_no_directory_is_read()
    {
        var resolved = await ResolveAsync(CampaignId, Notes("{\"type\":\"text\",\"text\":\"Cellar key\"}"));

        Assert.Empty(resolved);
        Assert.Equal(0, _investigators.Calls + _entities.Calls + _items.Calls + _handouts.Calls);
    }

    [Fact]
    public async Task Given_mentions_of_every_type_When_resolving_Then_each_resolves_to_its_current_name()
    {
        var notes = Notes(
            Mention("Investigator", HarveyId, "Harvey Walters"),
            Mention("HumanNpc", KnottId, "Mr. Knott"),
            Mention("MythosCreature", GhoulId, "Ghoul"),
            Mention("Item", DiaryId, "The diary"),
            Mention("Handout", DoorId, "The front door", $",\"ownerType\":\"Scene\",\"ownerId\":\"{SceneId}\""));

        var resolved = await ResolveAsync(CampaignId, notes);

        Assert.Equal(
            [
                new ResolvedKeeperNotesMention(MentionTargetType.Investigator, HarveyId, null, null, "Harvey Walters"),
                new ResolvedKeeperNotesMention(MentionTargetType.HumanNpc, KnottId, null, null, "Mr. Knott"),
                new ResolvedKeeperNotesMention(MentionTargetType.MythosCreature, GhoulId, null, null, "Ghoul"),
                new ResolvedKeeperNotesMention(MentionTargetType.Item, DiaryId, null, null, "Walter Corbitt's diary"),
                new ResolvedKeeperNotesMention(MentionTargetType.Handout, DoorId, MentionOwnerType.Scene, SceneId, "The front door"),
            ],
            resolved);
    }

    [Fact]
    public async Task Given_a_deleted_target_When_resolving_Then_its_name_is_null()
    {
        var resolved = await ResolveAsync(CampaignId, Notes(Mention("Item", Guid.NewGuid(), "Walter's ring")));

        Assert.Equal([new ResolvedKeeperNotesMention(MentionTargetType.Item, resolved[0].TargetId, null, null, null)], resolved);
    }

    [Fact]
    public async Task Given_targets_of_another_campaign_When_resolving_Then_every_name_is_null()
    {
        var notes = Notes(
            Mention("Investigator", HarveyId, "Harvey Walters"),
            Mention("HumanNpc", KnottId, "Mr. Knott"),
            Mention("Item", DiaryId, "The diary"));

        var resolved = await ResolveAsync(OtherCampaignId, notes);

        Assert.All(resolved, mention => Assert.Null(mention.Name));
        Assert.Equal(3, resolved.Count);
    }

    [Fact]
    public async Task Given_an_investigator_who_is_not_approved_When_resolving_Then_its_name_is_null()
    {
        var submittedId = Guid.Parse("99999999-9999-9999-9999-999999999999");

        var resolved = await ResolveAsync(CampaignId, Notes(Mention("Investigator", submittedId, "Lucy Ward")));

        Assert.Equal([new ResolvedKeeperNotesMention(MentionTargetType.Investigator, submittedId, null, null, null)], resolved);
    }

    [Fact]
    public async Task Given_a_handout_mention_with_the_wrong_owner_When_resolving_Then_its_name_is_null()
    {
        var wrongOwner = $",\"ownerType\":\"Item\",\"ownerId\":\"{Guid.Parse("99999999-9999-9999-9999-999999999999")}\"";

        var resolved = await ResolveAsync(CampaignId, Notes(Mention("Handout", DoorId, "The front door", wrongOwner)));

        Assert.Equal([new ResolvedKeeperNotesMention(MentionTargetType.Handout, DoorId, MentionOwnerType.Item, Guid.Parse("99999999-9999-9999-9999-999999999999"), null)], resolved);
    }
}
