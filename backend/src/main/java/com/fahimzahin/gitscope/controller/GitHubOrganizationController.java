package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.OrganizationOverview;
import com.fahimzahin.gitscope.dto.OrganizationMembers;
import com.fahimzahin.gitscope.service.GitHubOrganizationService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/github/organizations")
public class GitHubOrganizationController {
    private final GitHubOrganizationService organizations;

    public GitHubOrganizationController(GitHubOrganizationService organizations) {
        this.organizations = organizations;
    }

    @GetMapping("/{organization}")
    public OrganizationOverview getOrganization(@PathVariable("organization") String organization) {
        return organizations.getOrganization(organization);
    }

    @GetMapping("/{organization}/members")
    public OrganizationMembers getMembers(@PathVariable("organization") String organization) {
        return organizations.getPublicMembers(organization);
    }
}
