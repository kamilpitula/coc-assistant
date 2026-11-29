namespace CocAssistant.Api.IntegrationTests;

/// <summary>The Keeper-only mention-targets read (PBI-MEN-002): shape and order, Approved Investigators only, and 404s.</summary>
public class MentionTargetApiTests : IClassFixture<IdentityApiFactory>, IAsyncLifetime
{
    private const string KeeperOid = "mention-targets-keeper";
    private const string HarveyOid = "mention-targets-harvey";
    private const string LucyOid = "mention-targets-lucy";
    private const string OtherKeeperOid = "mention-targets-other-keeper";

    private const string Text = "{\"root\":{\"type\":\"root\",\"children\":[{\"type\":\"paragraph\",\"children\":[{\"type\":\"text\",\"text\":\"The door creaks open\"}]}]}}";

    private readonly IdentityApiFactory _factory;

    public MentionTargetApiTests(IdentityApiFactory factory) => _factory = factory;

    public Task InitializeAsync() => ResetDatabaseAsync(_factory);

    public Task DisposeAsync() => Task.CompletedTask;

    private static string TargetsUri(Guid campaignId) => $"/api/campaigns/{campaignId}/mention-targets";

    private static JsonElement Json(string json) => JsonDocument.Parse(json).RootElement.Clone();

    private static async Task<Guid> CreateScenarioAsync(HttpClient client, Guid campaignId, string oid, string title)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, $"/api/campaigns/{campaignId}/scenarios", oid, new { title }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> CreateSceneAsync(HttpClient client, Guid campaignId, Guid scenarioId, string oid, string title)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, $"/api/campaigns/{campaignId}/scenarios/{scenarioId}/scenes", oid, new { title }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> CreateHumanNpcAsync(HttpClient client, Guid campaignId, string oid, string name)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, $"/api/campaigns/{campaignId}/human-npcs", oid, new { name, age = 62 }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> CreateMythosCreatureAsync(HttpClient client, Guid campaignId, string oid, string name)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, $"/api/campaigns/{campaignId}/mythos-creatures", oid, new { name }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> CreateHandoutAsync(HttpClient client, string uri, string oid, string title)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, uri, oid, new { kind = "ReadAloud", visibility = "PlayerFacing", title, content = Json(Text) }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    [Fact]
    public async Task Given_a_Campaign_with_material_When_reading_targets_Then_each_list_is_ordered_and_only_Approved_Investigators_are_listed()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, HarveyOid);
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, LucyOid);
        var harveyId = await CreateApprovedAsync(client, campaignId, KeeperOid, HarveyOid, "Harvey Walters");
        await CreateSubmittedAsync(client, campaignId, LucyOid, "Lucy Ward");
        var ghoulId = await CreateMythosCreatureAsync(client, campaignId, KeeperOid, "Ghoul");
        var knottId = await CreateHumanNpcAsync(client, campaignId, KeeperOid, "Mr. Knott");
        var diaryId = (await CreateItemAsync(client, campaignId, KeeperOid)).GetProperty("id").GetGuid();
        var ringId = (await CreateItemAsync(client, campaignId, KeeperOid, "Walter's ring")).GetProperty("id").GetGuid();
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid, "The Haunting");
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        var doorId = await CreateHandoutAsync(client, $"/api/campaigns/{campaignId}/scenarios/{scenarioId}/scenes/{sceneId}/handouts", KeeperOid, "The front door");
        var engravingId = await CreateHandoutAsync(client, $"/api/campaigns/{campaignId}/items/{ringId}/handouts", KeeperOid, "Engraving");

        var response = await client.SendAsync(BuildRequest(HttpMethod.Get, TargetsUri(campaignId), KeeperOid));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var targets = await response.Content.ReadFromJsonAsync<JsonElement>();
        var investigators = targets.GetProperty("investigators").EnumerateArray().ToList();
        Assert.Equal([harveyId], investigators.Select(investigator => investigator.GetProperty("id").GetGuid()));
        Assert.Equal(["Harvey Walters"], investigators.Select(investigator => investigator.GetProperty("name").GetString()));
        var entities = targets.GetProperty("nonPlayerEntities").EnumerateArray().ToList();
        Assert.Equal(
            [(ghoulId, "MythosCreature", "Ghoul"), (knottId, "HumanNpc", "Mr. Knott")],
            entities.Select(entity => (entity.GetProperty("id").GetGuid(), entity.GetProperty("type").GetString()!, entity.GetProperty("name").GetString()!)));
        var items = targets.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal([diaryId, ringId], items.Select(item => item.GetProperty("id").GetGuid()));
        Assert.All(items, item => Assert.Equal(JsonValueKind.Null, item.GetProperty("holder").ValueKind));
        var handouts = targets.GetProperty("handouts").EnumerateArray().ToList();
        Assert.Equal([engravingId, doorId], handouts.Select(handout => handout.GetProperty("id").GetGuid()));
        var door = handouts.Single(handout => handout.GetProperty("id").GetGuid() == doorId);
        Assert.Equal(("ReadAloud", "PlayerFacing"), (door.GetProperty("kind").GetString(), door.GetProperty("visibility").GetString()));
        Assert.Equal(("Scene", sceneId, "The Corbitt House", "The Haunting"), OwnerOf(door));
        Assert.Equal(("Item", ringId, "Walter's ring", null), OwnerOf(handouts.Single(handout => handout.GetProperty("id").GetGuid() == engravingId)));
    }

    [Fact]
    public async Task Given_a_player_another_keeper_or_a_missing_Campaign_When_reading_targets_Then_each_is_404()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, HarveyOid);
        await CreateCampaignAsync(client, OtherKeeperOid);

        var player = await client.SendAsync(BuildRequest(HttpMethod.Get, TargetsUri(campaignId), HarveyOid));
        var otherKeeper = await client.SendAsync(BuildRequest(HttpMethod.Get, TargetsUri(campaignId), OtherKeeperOid));
        var missingCampaign = await client.SendAsync(BuildRequest(HttpMethod.Get, TargetsUri(Guid.NewGuid()), KeeperOid));

        Assert.Equal(HttpStatusCode.NotFound, player.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, otherKeeper.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, missingCampaign.StatusCode);
    }

    private static (string Type, Guid Id, string Title, string? ScenarioTitle) OwnerOf(JsonElement handout)
    {
        var owner = handout.GetProperty("owner");
        return (
            owner.GetProperty("type").GetString()!,
            owner.GetProperty("id").GetGuid(),
            owner.GetProperty("title").GetString()!,
            owner.TryGetProperty("scenarioTitle", out var scenarioTitle) && scenarioTitle.ValueKind != JsonValueKind.Null ? scenarioTitle.GetString() : null);
    }
}
